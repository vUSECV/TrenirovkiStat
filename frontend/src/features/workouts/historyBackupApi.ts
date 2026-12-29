import { z } from 'zod';

import { cloudHistorySchema, type CloudHistory } from './historyBackup';

export type BackupSession = { url: string; token: string };

export class BackupRequestError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

const sessionSchema = z.object({ token: z.string().min(1) });
const messages: Record<number, string> = {
  401: 'Не удалось войти. Проверь логин и пароль. Если сеанс истёк, войди снова.',
  403: 'Сервер отклонил доступ к истории.',
  404: 'По этому адресу нет сервера резервных копий TrenStat.',
  409: 'Копия на ПК изменилась. Повтори действие и снова проверь конфликтующие даты.',
  413: 'История превышает допустимый размер резервной копии на сервере.',
  503: 'На сервере не настроен аккаунт для резервных копий.',
};

function backupUrl(rawUrl: string) {
  try {
    const address = new URL(rawUrl.trim());
    if (address.protocol === 'https:' && address.hostname && !address.username && !address.password && !address.search && !address.hash) {
      return address.href.replace(/\/+$/, '') + '/api/history-backup';
    }
  } catch {
    throw new Error('Введи HTTPS-адрес сервера TrenStat.');
  }
  throw new Error('Введи HTTPS-адрес сервера TrenStat.');
}

async function request(url: string, method: 'GET' | 'POST' | 'PUT', token?: string, payload?: object) {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (payload) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    let response: Response;
    try {
      response = await fetch(url, {
        method, headers, signal: controller.signal, redirect: 'error',
        body: payload ? JSON.stringify(payload) : undefined,
      });
    } catch {
      throw new Error('Сервер недоступен. Проверь адрес, подключение и доступность ПК.');
    }
    if (!response.ok) throw new BackupRequestError(response.status, messages[response.status] ?? 'Не удалось выполнить запрос к серверу.');
    try {
      return await response.json() as unknown;
    } catch {
      throw new Error('Сервер вернул ответ в неизвестном формате.');
    }
  } finally {
    clearTimeout(timeout);
  }
}

export async function connectHistoryBackup(rawUrl: string, username: string, password: string): Promise<BackupSession> {
  const url = backupUrl(rawUrl);
  const response = sessionSchema.safeParse(await request(url + '/session', 'POST', undefined, { username: username.trim(), password }));
  if (!response.success) throw new Error('Сервер не подтвердил вход в TrenStat.');
  return { url, token: response.data.token };
}

export async function fetchHistoryBackup(session: BackupSession) {
  const result = cloudHistorySchema.safeParse(await request(session.url, 'GET', session.token));
  if (!result.success) throw new Error('Формат резервной копии не поддерживается.');
  return result.data;
}

export async function writeHistoryBackup(session: BackupSession, history: CloudHistory) {
  const result = z.object({ revision: z.number().int().positive() })
    .safeParse(await request(session.url, 'PUT', session.token, history));
  if (!result.success || result.data.revision !== history.revision + 1) {
    throw new Error('Сервер не подтвердил запись. Проверь состояние копии перед повтором.');
  }
}
