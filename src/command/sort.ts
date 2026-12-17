import path from 'path';
import { IConfig } from '../common/data/types/config';
import { readJsonFile, readYamlFile, writeFile } from '../common/helper/file';
import { logger, loggerError, loggerWarning } from '../common/helper/logger';
import { sortObjectByReference } from '../common/helper/sort';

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
 * Reorders every target locale so its keys follow the default locale's order.
 * Supports an optional target locale argument and a `--dry-run` flag.
 */
export async function startSortApp(configJson: IConfig): Promise<void> {
  const isDryRun = process.argv.includes('--dry-run');
  const specifiedTarget = process.argv?.[3]?.startsWith('--') ? undefined : process.argv?.[3];

  // 1. Identify primary/default locale used as the reference order
  const defaultLocaleCode = configJson.defaultLocale || configJson.locales[0]?.lang;
  const defaultLocaleEntry = configJson.locales.find(
    (d) => d.lang.toLowerCase() === defaultLocaleCode.toLowerCase()
  );

  if (!defaultLocaleEntry) {
    loggerError(`Default locale "${defaultLocaleCode}" is not defined in configuration locales.`);
    process.exit(1);
  }

  const defaultFilePath = path.resolve(process.cwd(), configJson.localePath, defaultLocaleEntry.file);

  let referenceData: Record<string, any> = {};
  try {
    referenceData = await readLocaleData(configJson, defaultFilePath);
  } catch (e: any) {
    loggerError(`Failed to load default locale from "${defaultFilePath}": ${e?.message}`);
    process.exit(1);
  }

  if (Object.keys(referenceData).length === 0) {
    loggerWarning(`Default locale "${defaultLocaleEntry.file}" has no translation keys to use as sort order.`);
    return;
  }

  // 2. Determine target locales to sort
  let targets = configJson.locales.filter((d) => d.lang.toLowerCase() !== defaultLocaleCode.toLowerCase());

  if (specifiedTarget) {
    const matched = targets.find((d) => d.lang.toLowerCase() === specifiedTarget.toLowerCase());
    if (!matched) {
      loggerError(`Target locale "${specifiedTarget}" is not configured or is the default locale.`);
      process.exit(1);
    }
    targets = [matched];
  }

  if (targets.length === 0) {
    loggerWarning('No secondary target locales found to sort.');
    return;
  }

  logger(`Sorting target locales by "${defaultLocaleCode}" key order...`);
  if (isDryRun) {
    logger('🔍 DRY-RUN MODE: No files will be modified on disk.');
  }

  let totalSorted = 0;

  // 3. Reorder each target locale and write it back
  for (const targetLocale of targets) {
    const targetFilePath = path.resolve(process.cwd(), configJson.localePath, targetLocale.file);
    let targetData: Record<string, any> = {};

    try {
      targetData = await readLocaleData(configJson, targetFilePath);
    } catch (e: any) {
      loggerWarning(`Failed to load locale "${targetLocale.lang}" from "${targetFilePath}": ${e?.message}`);
      continue;
    }

    const sortedData = sortObjectByReference(targetData, referenceData);
    const isChanged = JSON.stringify(targetData) !== JSON.stringify(sortedData);

    if (!isChanged) {
      logger(`Locale "${targetLocale.lang}" already follows the default key order ✅`);
      continue;
    }

    if (isDryRun) {
      logger(`[dry-run] Locale "${targetLocale.lang}" would be reordered to match "${defaultLocaleCode}".`);
      totalSorted += 1;
      continue;
    }

    try {
      await writeFile(configJson.type, targetFilePath, sortedData, configJson.style);
      logger(`Sorted locale "${targetLocale.file}" to match "${defaultLocaleCode}" key order ✅`);
      totalSorted += 1;
    } catch (e: any) {
      loggerError(`Failed to write sorted file "${targetLocale.file}": ${e?.message}`);
    }
  }

  if (isDryRun) {
    logger(`Dry-run complete. Total locales that would be reordered: ${totalSorted}.`);
  } else {
    logger(`Sort completed successfully! Total locales reordered: ${totalSorted}.`);
  }
}
