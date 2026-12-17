import path from 'path';
import constant from '../common/data/constant';
import { IConfig, TTranslateProvider } from '../common/data/types/config';
import { getValueByPath, setValue } from '../common/helper/add';
import { getPositionalArgument } from '../common/helper/command';
import { cleanup, resolveCommandKey } from '../common/helper/common';
import { getBackupFilePath, readJsonFile, readYamlFile, writeFile, writeTempFile } from '../common/helper/file';
import { getClipBoardy } from '../common/helper/inject';
import { logger, loggerError, loggerWarning } from '../common/helper/logger';
import { getTranslate } from '../common/helper/translate';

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
 * Replaces the value of an existing key in every locale where it exists.
 * The key must be passed on the command; the replacement text is read from the clipboard.
 */
export async function startChangeApp(
  configJson: IConfig,
  provider: TTranslateProvider = 'bing-translate'
): Promise<void> {
  const clipboardy = await getClipBoardy();
  const keyLength = configJson.keyLength ?? constant.LIMIT_OF_TRANSLATE_KEYS;
  const rawKey = getPositionalArgument()?.trim() ?? '';

  // 1. Resolve and validate key from command argument (never clipboard)
  if (!rawKey) {
    loggerError('Changing a translation requires a key argument (e.g. "lee-tr change checkout.button.continue").');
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

  // 2. Read replacement text from clipboard
  let value = '';
  try {
    value = await clipboardy.read();
    if (!value || !value.trim()) {
      loggerError('The replacement text cannot be empty or only whitespace.');
      process.exit(1);
    }
  } catch (e: any) {
    loggerError(`Clipboard is empty or could not be read: ${e?.message}`);
    process.exit(1);
  }

  // 3. Load locale content, snapshot backups, and detect the existing key
  const keyPath = keys.split('.').filter(Boolean);
  const localeData: Record<string, Record<string, any>> = {};
  const existingLocales: IConfig['locales'] = [];

  for (const locale of configJson.locales) {
    try {
      const filePath = path.resolve(process.cwd(), configJson.localePath, locale.file);
      const text = await readLocaleData(configJson, filePath);
      await writeTempFile(getBackupFilePath(locale.lang), text);

      if (getValueByPath(text, keyPath) !== undefined) {
        localeData[locale.file] = text;
        existingLocales.push(locale);
      } else {
        loggerWarning(`Key "${keys}" does not exist in "${locale.file}". Skipping.`);
      }
    } catch (e: any) {
      loggerError(`Failed loading locale "${locale.file}": ${e?.message || 'Unexpected error'}`);
      process.exit(1);
    }
  }

  if (existingLocales.length === 0) {
    loggerError(`Key "${keys}" does not exist in any configured locale.`);
    process.exit(1);
  }

  // 4. Translate the replacement value for each locale where the key exists
  for (const locale of existingLocales) {
    try {
      const valueTran = await getTranslate({
        text: value,
        from: 'auto-detect',
        to: locale.lang,
        provider,
      });
      setValue(localeData[locale.file], keyPath, valueTran ?? value);
    } catch (e: any) {
      loggerError(`Translation failed for locale "${locale.lang}": ${e?.message}`);
      process.exit(1);
    }
  }

  // 5. Write updated translations to disk with rollback protection
  for (const locale of existingLocales) {
    try {
      const writePath = path.join(process.cwd(), configJson.localePath, locale.file);
      await writeFile(configJson.type, writePath, localeData[locale.file], configJson.style);
    } catch (e: any) {
      loggerError(`Failed saving "${locale.file}": ${e?.message}`);
      await cleanup(configJson, 'ROLLBACK');
      process.exit(1);
    }
  }

  logger(`Changed "${keys}" across ${existingLocales.length} locale(s) successfully!`);
}
