import fs from 'fs';
import path from 'path';
import readline from 'readline/promises';
import constant from '../common/data/constant';
import {
  IConfig,
  IConfigStyle,
  TConfigType,
  TEndOfLineStyle,
  TKeyQuoteStyle,
  TTrailingCommaStyle,
  TValueQuoteStyle,
} from '../common/data/types/config';
import { LANGUAGE_CODES, LanguageCode } from '../common/data/types/lang';
import { getValueOfCommand } from '../common/helper/command';
import { getLocaleExtension, isFileExisting, isFileExistingSync, resolveConfigPath, writeFile } from '../common/helper/file';
import { logger, loggerError, loggerWarning } from '../common/helper/logger';

export async function startInitApp(): Promise<void> {
  const configPath = resolveConfigPath(getValueOfCommand(constant.COMMAND.CONFIG_FILE_PATH));
  const isForce = process.argv.includes('--force');
  const isYes = process.argv.includes('--yes') || process.argv.includes('-y');

  // Check if config already exists
  if (isFileExistingSync(configPath) && !isForce) {
    loggerWarning(`Configuration file already exists at "${configPath}". Use --force to overwrite.`);
    return;
  }

  // Parse flags or defaults
  let selectedType: TConfigType = (getValueOfCommand('--type') as TConfigType) || 'module';
  if (selectedType && !['module', 'json', 'commonjs', 'yaml', 'yml'].includes(selectedType)) {
    loggerWarning(`Invalid --type "${selectedType}". Defaulting to "module".`);
    selectedType = 'module';
  }
  let localeDirectory: string = getValueOfCommand('--localePath') || 'src/locales';
  let defaultLang: LanguageCode = (getValueOfCommand('--defaultLocale') as LanguageCode) || 'en';
  let targetLangsRaw: string = getValueOfCommand('--locales') || 'km';

  // Optional style flags
  const styleConfig: IConfigStyle = {};
  const keyQuoteFlag = getValueOfCommand('--keyQuote');
  if (keyQuoteFlag) {
    const normalizedKeyQuote = keyQuoteFlag.trim().toLowerCase();
    if (['single', 'double', 'none'].includes(normalizedKeyQuote)) {
      styleConfig.keyQuote = normalizedKeyQuote as TKeyQuoteStyle;
    } else {
      loggerWarning(`Invalid --keyQuote "${keyQuoteFlag}". Allowed values: single, double, none.`);
    }
  }
  const valueQuoteFlag = getValueOfCommand('--valueQuote');
  if (valueQuoteFlag) {
    const normalizedValueQuote = valueQuoteFlag.trim().toLowerCase();
    if (['single', 'double'].includes(normalizedValueQuote)) {
      styleConfig.valueQuote = normalizedValueQuote as TValueQuoteStyle;
    } else {
      loggerWarning(`Invalid --valueQuote "${valueQuoteFlag}". Allowed values: single, double.`);
    }
  }
  const indentFlag = getValueOfCommand('--indent');
  if (indentFlag !== undefined) {
    const parsedIndent = Number(indentFlag);
    if (Number.isInteger(parsedIndent) && parsedIndent >= 1 && parsedIndent <= 8) {
      styleConfig.indent = parsedIndent;
    } else {
      loggerWarning(`Invalid --indent "${indentFlag}". Must be an integer between 1 and 8.`);
    }
  }
  const trailingCommaFlag = getValueOfCommand('--trailingComma');
  if (trailingCommaFlag) {
    const normalizedTrailing = trailingCommaFlag.trim().toLowerCase();
    if (['none', 'es5', 'all'].includes(normalizedTrailing)) {
      styleConfig.trailingComma = normalizedTrailing as TTrailingCommaStyle;
    } else {
      loggerWarning(`Invalid --trailingComma "${trailingCommaFlag}". Allowed values: none, es5, all.`);
    }
  }
  const endOfLineFlag = getValueOfCommand('--endOfLine');
  if (endOfLineFlag) {
    const normalizedEol = endOfLineFlag.trim().toLowerCase();
    if (['lf', 'crlf', 'cr', 'auto'].includes(normalizedEol)) {
      styleConfig.endOfLine = normalizedEol as TEndOfLineStyle;
    } else {
      loggerWarning(`Invalid --endOfLine "${endOfLineFlag}". Allowed values: lf, crlf, cr, auto.`);
    }
  }
  const activeStyle = Object.keys(styleConfig).length > 0 ? styleConfig : undefined;

  // Optional key length (defaults to the constant value)
  let keyLength = constant.LIMIT_OF_TRANSLATE_KEYS;
  const keyLengthFlag = getValueOfCommand('--keyLength');
  if (keyLengthFlag !== undefined) {
    const parsedKeyLength = Number(keyLengthFlag);
    if (Number.isInteger(parsedKeyLength) && parsedKeyLength >= 1) {
      keyLength = parsedKeyLength;
    } else {
      loggerWarning(`Invalid --keyLength "${keyLengthFlag}". Must be a positive integer.`);
    }
  }

  // Interactive prompts if running in interactive terminal and --yes was not passed
  if (process.stdin.isTTY && !isYes) {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    try {
      console.log('\n🚀 Welcome to lee-tr-cli Setup Wizard\n');

      const answerType = await rl.question('? Translation file format [module (TS) / json / commonjs (JS) / yaml] (default: module): ');
      if (answerType.trim()) {
        const normalized = answerType.trim().toLowerCase();
        if (['module', 'json', 'commonjs', 'yaml', 'yml'].includes(normalized)) {
          selectedType = normalized as TConfigType;
        } else {
          loggerWarning(`Invalid format "${answerType}". Defaulting to "module".`);
        }
      }

      const answerPath = await rl.question('? Directory for translation files (default: src/locales): ');
      if (answerPath.trim()) {
        localeDirectory = answerPath.trim();
      }

      const answerDefault = await rl.question('? Default primary language code (default: en): ');
      if (answerDefault.trim()) {
        const normalized = answerDefault.trim().toLowerCase() as LanguageCode;
        if (LANGUAGE_CODES.includes(normalized)) {
          defaultLang = normalized;
        } else {
          loggerWarning(`Language code "${answerDefault}" not recognized. Defaulting to "en".`);
        }
      }

      const answerTargets = await rl.question('? Target languages (comma-separated, default: km): ');
      if (answerTargets.trim()) {
        targetLangsRaw = answerTargets.trim();
      }

      const answerKeyLength = await rl.question(
        `? Maximum key length per dot segment (default: ${constant.LIMIT_OF_TRANSLATE_KEYS}): `
      );
      if (answerKeyLength.trim()) {
        const parsedKeyLength = Number(answerKeyLength.trim());
        if (Number.isInteger(parsedKeyLength) && parsedKeyLength >= 1) {
          keyLength = parsedKeyLength;
        } else {
          loggerWarning(`Invalid key length "${answerKeyLength}". Must be a positive integer.`);
        }
      }
    } finally {
      rl.close();
    }
  }

  // Normalize target languages
  const targetLangs: LanguageCode[] = targetLangsRaw
    .split(',')
    .map((s) => s.trim().toLowerCase() as LanguageCode)
    .filter((code) => code && code !== defaultLang && LANGUAGE_CODES.includes(code));

  if (targetLangs.length === 0) {
    targetLangs.push('km' as LanguageCode);
  }

  const extension = getLocaleExtension(selectedType);
  const fullLocaleDir = path.resolve(process.cwd(), localeDirectory);

  // 1. Create target directory
  try {
    await fs.promises.mkdir(fullLocaleDir, { recursive: true });
  } catch (e: any) {
    loggerError(`Failed to create directory "${fullLocaleDir}": ${e?.message}`);
    process.exit(1);
  }

  // 2. Prepare starter locale files
  const starterContent = {
    common: {
      greeting: 'Hello',
      welcome: 'Welcome to our application',
    },
  };

  const defaultFileName = `${defaultLang}.${extension}`;
  const defaultFilePath = path.join(fullLocaleDir, defaultFileName);
  try {
    await writeFile(selectedType, defaultFilePath, starterContent, activeStyle);
    logger(`Created starter reference locale: ${defaultFileName}`);
  } catch (e: any) {
    loggerError(`Failed to write starter locale file: ${e?.message}`);
    process.exit(1);
  }

  // 3. Create target locale files
  const localesConfig: IConfig['locales'] = [
    {
      lang: defaultLang,
      file: defaultFileName,
    },
  ];

  for (const targetLang of targetLangs) {
    const targetFileName = `${targetLang}.${extension}`;
    const targetFilePath = path.join(fullLocaleDir, targetFileName);
    try {
      await writeFile(selectedType, targetFilePath, {}, activeStyle);
      localesConfig.push({
        lang: targetLang,
        file: targetFileName,
      });
      logger(`Created target locale file: ${targetFileName}`);
    } catch (e: any) {
      loggerError(`Failed to write target locale file "${targetFileName}": ${e?.message}`);
    }
  }

  // 4. Create and save config.json
  const fullConfigDir = path.dirname(configPath);
  try {
    await fs.promises.mkdir(fullConfigDir, { recursive: true });
    const configPayload: IConfig = {
      type: selectedType,
      defaultLocale: defaultLang,
      locales: localesConfig,
      localePath: localeDirectory,
      keyLength,
      ...(activeStyle ? { style: activeStyle } : {}),
    };

    await fs.promises.writeFile(configPath, JSON.stringify(configPayload, null, constant.FORMAT.SPACE), 'utf8');
    logger(`Configuration saved to "${configPath}" ✅`);
  } catch (e: any) {
    loggerError(`Failed to save configuration to "${configPath}": ${e?.message}`);
    process.exit(1);
  }

  console.log('\n🎉 Project initialized successfully!');
  console.log(`📁 Locales location: ${localeDirectory}`);
  console.log(`⚙️  Config file:      ${configPath}\n`);
  console.log('Next steps:');
  console.log('  1. Copy a phrase to your clipboard (e.g. "Submit Form")');
  console.log('  2. Run: npx lee-tr t button.submit');
  console.log('  3. Or run: npx lee-tr sync (to sync missing keys)\n');
}
