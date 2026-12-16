import path from 'path';
import constant from '../data/constant';
import { IConfig, TTranslateProvider } from '../data/types/config';
import { getBackupFilePath, isFileExisting, readJsonFile, writeFile } from './file';
import { loggerError, loggerWarning } from './logger';
import { getTranslate } from './translate';

/**
 * Joins words into camelCase. A single-token segment is returned unchanged so
 * explicit keys such as `helloWorld` keep their existing casing.
 */
function camelizeWords(words: string[], preserveSingleToken: boolean): string {
  if (words.length === 0) return '';
  if (words.length === 1) return preserveSingleToken ? words[0] : words[0].toLowerCase();

  return words
    .map((word, index) =>
      index === 0 ? word.toLowerCase() : word.charAt(0).toUpperCase() + word.slice(1)
    )
    .join('');
}

export function objectKey(text: string, keyLength: number = constant.LIMIT_OF_TRANSLATE_KEYS): string {
  text = text.replace(/\{.*?\}/g, '');
  const words = text.replace(/[^\w\s]/g, '').split(/\s+/).filter(Boolean); // Remove special characters
  const formattedText = camelizeWords(words, false);

  return formattedText.slice(0, keyLength);
}

export function removeSpaceAndSpecialChar(
  text: string,
  keyLength: number = constant.LIMIT_OF_TRANSLATE_KEYS
): string {
  text = text.replace(/\{.*?\}/g, '');
  text = text.replace(/\.{2,}/g, '.'); // Collapse multiple dots into one

  // Treat each dot segment as an independent key: preserve its casing and
  // apply the key length limit per segment.
  const segments = text
    .replace(/[^\w\s.]/g, '')
    .split('.')
    .map((segment) => camelizeWords(segment.trim().split(/\s+/).filter(Boolean), true))
    .filter(Boolean);

  return segments.map((segment) => segment.slice(0, keyLength)).join('.');
}

// Backward-compatible alias for the previous typo
export const removeSpaceAndSpacialChar = removeSpaceAndSpecialChar;

export const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function removeQuotesFromJsonKeys(jsonString: string): string {
  return jsonString.replace(/"([a-zA-Z0-9_]+)"\s*:/g, '$1:');
}

export async function cleanup(config: IConfig, reason: string): Promise<void> {
  try {
    for (const locale of config.locales) {
      const backupPath = getBackupFilePath(locale.lang);
      if (!(await isFileExisting(backupPath))) {
        continue;
      }

      let text: any = undefined;
      try {
        text = readJsonFile(backupPath);
        if (!text) {
          text = (await import(backupPath))?.default;
        }
      } catch {}

      if (text) {
        const textJson = text && typeof text === 'object' ? text : {};
        const destPath = path.join(process.cwd(), config.localePath, locale.file);
        await writeFile(config.type, destPath, textJson, config.style);
      }
    }
    loggerWarning(`Cleanup triggered (reason: ${reason}). Restored locale files from snapshot.`);
  } catch (err: any) {
    loggerWarning(`Cleanup failed: ${err?.message || String(err)}`);
  }
}

export function textToNestedObject(pathStr: string, value: any): Record<string, any> {
  const keys = pathStr.split('.').filter(Boolean);
  return keys.reduceRight((acc, key) => ({ [key]: acc }), value);
}

export function hasKeyOrObject(target: Record<string, any>, compare: Record<string, any>): boolean {
  try {
    // Search by key name string
    if (typeof compare === 'string') {
      if (!target || typeof target !== 'object') return false;
      if (compare in target) return true;
      return Object.values(target).some((value) => hasKeyOrObject(value, compare));
    }

    // Compare object structure
    if (compare && typeof compare === 'object') {
      if (!target || typeof target !== 'object') return false;
      return Object.entries(compare).every(([key, compareValue]) => {
        if (!(key in target)) return false;

        const targetValue = target[key];

        // Target already has a primitive value. Any deeper compare is considered existing.
        if (targetValue === null || typeof targetValue !== 'object' || Array.isArray(targetValue)) {
          return true;
        }

        // Both are objects -> continue recursively.
        if (compareValue && typeof compareValue === 'object') {
          return hasKeyOrObject(targetValue, compareValue);
        }

        return true;
      });
    }

    return false;
  } catch (e: any) {
    loggerError(`Key collision check failed: ${e?.message}`);
    return false;
  }
}

export function deepMerge(target: Record<string, any>, source: Record<string, any>): Record<string, any> {
  for (const key of Object.keys(source)) {
    const sourceValue = source[key];
    const targetValue = target[key];

    if (
      sourceValue &&
      typeof sourceValue === 'object' &&
      !Array.isArray(sourceValue) &&
      targetValue &&
      typeof targetValue === 'object' &&
      !Array.isArray(targetValue)
    ) {
      deepMerge(targetValue, sourceValue);
    } else {
      target[key] = sourceValue;
    }
  }

  return target;
}

export function isEnglish(text: string): boolean {
  return /^[A-Za-z0-9\s.,!?'"():;@#$%^&*+=/_\-`~[\]{}<>|\\]*$/.test(text);
}

/**
 * Sanitizes a key passed as a command argument, translating non-English keys to English
 * before applying the `keyLength` limit per dot segment.
 */
export async function resolveCommandKey(
  rawKey: string,
  keyLength: number = constant.LIMIT_OF_TRANSLATE_KEYS,
  provider: TTranslateProvider = 'bing-translate'
): Promise<string> {
  const sanitized = removeSpaceAndSpecialChar(rawKey, keyLength);
  if (!sanitized || isEnglish(sanitized)) {
    return sanitized;
  }

  const translated = await getTranslate({ text: sanitized, provider });
  return removeSpaceAndSpecialChar(translated ?? sanitized, keyLength) || sanitized;
}
