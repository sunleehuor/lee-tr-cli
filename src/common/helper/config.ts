import path from 'path';
import { IConfig, TRANSLATE_PROVIDERS } from '../data/types/config';
import { LANGUAGE_CODES, LanguageCode } from '../data/types/lang';
import { isFileExisting } from './file';
import { loggerError, loggerWarning } from './logger';

export interface IValidationResult {
  isValid: boolean;
  message?: string;
}

/**
 * Validates the loaded configuration object against schema and disk state.
 *
 * @param config - The parsed configuration object.
 * @returns True if valid, false otherwise (errors logged).
 */
export async function validateConfig(config: IConfig): Promise<boolean> {
  if (!config) {
    loggerError('Configuration file is empty or could not be loaded.');
    return false;
  }

  // Validate package type
  if (!config.type) {
    loggerError('Configuration error: "type" is missing.');
    return false;
  }

  const validTypes = ['commonjs', 'module', 'json', 'yaml', 'yml'];
  if (!validTypes.includes(config.type)) {
    loggerError(`Configuration error: "type" must be one of: ${validTypes.join(', ')}.`);
    return false;
  }

  // Validate locale path
  if (!config.localePath) {
    loggerError('Configuration error: "localePath" is missing.');
    return false;
  }

  // Validate optional key length
  if (config.keyLength !== undefined) {
    if (typeof config.keyLength !== 'number' || !Number.isInteger(config.keyLength) || config.keyLength < 1) {
      loggerError('Configuration error: "keyLength" must be a positive integer.');
      return false;
    }
  }

  // Validate optional translation provider
  if (config.provider !== undefined && !TRANSLATE_PROVIDERS.includes(config.provider)) {
    loggerError(`Configuration error: "provider" must be one of: ${TRANSLATE_PROVIDERS.join(', ')}.`);
    return false;
  }

  // Validate locales list
  if (!config.locales || !Array.isArray(config.locales) || config.locales.length === 0) {
    loggerError('Configuration error: "locales" must be a non-empty array.');
    return false;
  }

  // Validate language codes
  const validCodes = LANGUAGE_CODES.map((d) => d.toLowerCase());
  for (const locale of config.locales) {
    if (!validCodes.includes(locale.lang.toLowerCase() as LanguageCode)) {
      loggerError(`Configuration error: Language code "${locale.lang}" is not supported. Check docs for valid codes.`);
      return false;
    }
  }

  // Validate physical file existence and file extension match
  for (const locale of config.locales) {
    const fullFilePath = path.join(process.cwd(), config.localePath, locale.file);
    try {
      const exists = await isFileExisting(fullFilePath);
      if (!exists) {
        loggerError(`Locale file not found: "${fullFilePath}" does not exist.`);
        return false;
      }

      const isMatch =
        (config.type === 'json' && locale.file.endsWith('.json')) ||
        (config.type === 'commonjs' && (locale.file.endsWith('.js') || locale.file.endsWith('.cjs'))) ||
        (config.type === 'module' && (locale.file.endsWith('.ts') || locale.file.endsWith('.js') || locale.file.endsWith('.mjs'))) ||
        ((config.type === 'yaml' || config.type === 'yml') && (locale.file.endsWith('.yaml') || locale.file.endsWith('.yml')));

      if (!isMatch) {
        loggerError(`File format mismatch: File "${locale.file}" does not match configured type "${config.type}".`);
        return false;
      }
    } catch {
      loggerError(`Failed to access locale file: "${fullFilePath}".`);
      return false;
    }
  }

  // Validate optional style configuration
  if (config.style !== undefined) {
    if (typeof config.style !== 'object' || config.style === null || Array.isArray(config.style)) {
      loggerError('Configuration error: "style" must be an object.');
      return false;
    }

    const validKeyQuotes = ['single', 'double', 'none'];
    if (config.style.keyQuote !== undefined && !validKeyQuotes.includes(config.style.keyQuote)) {
      loggerError(`Configuration error: "style.keyQuote" must be one of: ${validKeyQuotes.join(', ')}.`);
      return false;
    }

    const validValueQuotes = ['single', 'double'];
    if (config.style.valueQuote !== undefined && !validValueQuotes.includes(config.style.valueQuote)) {
      loggerError(`Configuration error: "style.valueQuote" must be one of: ${validValueQuotes.join(', ')}.`);
      return false;
    }

    if (
      config.style.indent !== undefined &&
      (typeof config.style.indent !== 'number' || !Number.isInteger(config.style.indent) || config.style.indent < 1 || config.style.indent > 8)
    ) {
      loggerError('Configuration error: "style.indent" must be an integer between 1 and 8.');
      return false;
    }

    const validTrailingCommas = ['none', 'es5', 'all'];
    if (config.style.trailingComma !== undefined && !validTrailingCommas.includes(config.style.trailingComma)) {
      loggerError(`Configuration error: "style.trailingComma" must be one of: ${validTrailingCommas.join(', ')}.`);
      return false;
    }

    const validEndOfLines = ['lf', 'crlf', 'cr', 'auto'];
    if (config.style.endOfLine !== undefined && !validEndOfLines.includes(config.style.endOfLine)) {
      loggerError(`Configuration error: "style.endOfLine" must be one of: ${validEndOfLines.join(', ')}.`);
      return false;
    }

    if (
      config.type === 'json' &&
      ((config.style.keyQuote && config.style.keyQuote !== 'double') ||
        (config.style.valueQuote && config.style.valueQuote !== 'double') ||
        (config.style.trailingComma && config.style.trailingComma !== 'none'))
    ) {
      loggerWarning('JSON format requires double quotes and no trailing commas; quote and trailingComma overrides will be ignored for "json" type.');
    }
  }

  return true;
}
