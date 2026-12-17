import path from 'path';
import constant from '../common/data/constant';
import { IConfig, TTranslateProvider } from '../common/data/types/config';
import { deleteValueByPath, getValueByPath } from '../common/helper/add';
import { getPositionalArguments } from '../common/helper/command';
import { cleanup, resolveCommandKey } from '../common/helper/common';
import { getBackupFilePath, readJsonFile, readYamlFile, writeFile, writeTempFile } from '../common/helper/file';
import { logger, loggerError, loggerWarning } from '../common/helper/logger';

/**
 * Loads a locale file into a plain object based on the configured file type.
 */
async function readLocaleData(configJson: IConfig, filePath: string): Promise<Record<string, any>> {
  if (configJson.type === 'json') {
    return readJsonFile(filePath) || {};
  }
  if (configJson.type === 'yaml' || configJson.type === 'yml') {
    return readYamlFile(filePath) || {};
  }
  return (await import(filePath))?.default || {};
}

/**
 * Removes an existing key from all configured locales (or a single target locale).
 * The key must be passed on the command. Supports `--dry-run` to preview deletions.
 */
export async function startDeleteApp(
  configJson: IConfig,
  provider: TTranslateProvider = 'bing-translate'
): Promise<void> {
  const isDryRun = process.argv.includes('--dry-run');
  const positional = getPositionalArguments();
  const rawKey = positional[0]?.trim() ?? '';
  const specifiedTarget = positional[1]?.trim();
  const keyLength = configJson.keyLength ?? constant.LIMIT_OF_TRANSLATE_KEYS;

  // 1. Resolve and validate key from command argument (never clipboard)
  if (!rawKey) {
    loggerError('Deleting a translation requires a key argument (e.g. "lee-tr delete checkout.button.continue").');
    process.exit(1);
  }

  let keys = '';
  try {
    logger('Checking translation key...');
    keys = await resolveCommandKey(rawKey, keyLength, provider);
    if (!keys) {
      throw new Error('The key is empty after removing spaces and special characters.');
    }
    logger(`Translation key: "${keys}"`);
  } catch (e: any) {
    loggerError(`Translation key must be valid: ${e?.message || 'Unexpected error'}`);
    process.exit(1);
  }

  // 2. Determine target locales to delete from
  let targets = configJson.locales;
  if (specifiedTarget) {
    const matched = targets.find((d) => d.lang.toLowerCase() === specifiedTarget.toLowerCase());
    if (!matched) {
      loggerError(`Target locale "${specifiedTarget}" is not defined in configuration locales.`);
      process.exit(1);
    }
    targets = [matched];
  }

  logger(`Deleting key "${keys}"...`);
  if (isDryRun) {
    logger('🔍 DRY-RUN MODE: No files will be modified on disk.');
  }

  // 3. Snapshot every configured locale so rollback is always safe
  if (!isDryRun) {
    for (const locale of configJson.locales) {
      try {
        const filePath = path.resolve(process.cwd(), configJson.localePath, locale.file);
        const text = await readLocaleData(configJson, filePath);
        await writeTempFile(getBackupFilePath(locale.lang), text);
      } catch (e: any) {
        loggerError(`Failed loading locale "${locale.file}": ${e?.message || 'Unexpected error'}`);
        process.exit(1);
      }
    }
  }

  // 4. Collect targeted locales containing the key
  const keyPath = keys.split('.').filter(Boolean);
  const localeData: Record<string, Record<string, any>> = {};
  const affectedLocales: IConfig['locales'] = [];

  for (const locale of targets) {
    try {
      const filePath = path.resolve(process.cwd(), configJson.localePath, locale.file);
      const text = await readLocaleData(configJson, filePath);

      if (getValueByPath(text, keyPath) !== undefined) {
        localeData[locale.file] = text;
        affectedLocales.push(locale);
      } else {
        loggerWarning(`Key "${keys}" does not exist in "${locale.file}". Skipping.`);
      }
    } catch (e: any) {
      loggerError(`Failed loading locale "${locale.file}": ${e?.message || 'Unexpected error'}`);
      process.exit(1);
    }
  }

  if (affectedLocales.length === 0) {
    loggerError(`Key "${keys}" does not exist in any configured locale.`);
    process.exit(1);
  }

  if (isDryRun) {
    for (const locale of affectedLocales) {
      logger(`[dry-run] Locale "${locale.lang}" (${locale.file}) would have "${keys}" deleted.`);
    }
    logger(`Dry-run complete. Total locales that would be updated: ${affectedLocales.length}.`);
    return;
  }

  // 4. Remove the key and write updated locale files with rollback protection
  let deletedCount = 0;
  for (const locale of affectedLocales) {
    try {
      deleteValueByPath(localeData[locale.file], keyPath);
      const writePath = path.join(process.cwd(), configJson.localePath, locale.file);
      await writeFile(configJson.type, writePath, localeData[locale.file], configJson.style);
      logger(`Deleted "${keys}" from "${locale.file}" ✅`);
      deletedCount += 1;
    } catch (e: any) {
      loggerError(`Failed saving "${locale.file}": ${e?.message}`);
      await cleanup(configJson, 'ROLLBACK');
      process.exit(1);
    }
  }

  logger(`Delete completed successfully! Total locales updated: ${deletedCount}.`);
}
