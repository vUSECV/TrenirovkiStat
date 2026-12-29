const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const animationImport = '@/features/exercises/exerciseAnimations';
const localAnimations = join(__dirname, 'src/features/exercises/exerciseAnimations.local.ts');

if (existsSync(localAnimations)) {
  const defaultResolver = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    const target = moduleName === animationImport ? localAnimations : moduleName;
    return defaultResolver
      ? defaultResolver(context, target, platform)
      : context.resolveRequest(context, target, platform);
  };
}

module.exports = config;
