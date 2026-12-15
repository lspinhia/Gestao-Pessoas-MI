'use strict';

const fs = require('fs');
const path = require('path');
const ResEdit = require('resedit');

/**
 * Parse a semver-like version string into 4 numeric Windows PE version components.
 * @param {string} versionStr
 * @returns {[number, number, number, number]}
 */
function parseVersionParts(versionStr) {
  const numeric = String(versionStr || '1.0.0').split('-')[0];
  const rawParts = numeric.split('.').map(function (part) {
    const parsed = Number.parseInt(part, 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  });
  return [
    rawParts[0] || 0,
    rawParts[1] || 0,
    rawParts[2] || 0,
    rawParts[3] || 0
  ];
}

/**
 * electron-builder afterPack hook that embeds icons/icon.ico and version metadata
 * into the packaged Windows executable when signAndEditExecutable is disabled.
 * @param {import('electron-builder').AfterPackContext} context
 */
module.exports = async function afterPack(context) {
  if (!context || context.electronPlatformName !== 'win32') {
    return;
  }

  const productFilename = context.packager.appInfo.productFilename;
  const exePath = path.join(context.appOutDir, `${productFilename}.exe`);
  const iconPath = path.resolve(__dirname, 'app', 'icons', 'icon.ico');

  if (!fs.existsSync(exePath)) {
    throw new Error(`afterPack: executable not found at ${exePath}`);
  }
  if (!fs.existsSync(iconPath)) {
    throw new Error(`afterPack: icon file not found at ${iconPath}`);
  }

  const data = fs.readFileSync(exePath);
  const exe = ResEdit.NtExecutable.from(data, { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(exe);

  const existingGroups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const groupId = existingGroups.length > 0 ? existingGroups[0].id : 1;
  const groupLang = existingGroups.length > 0 ? existingGroups[0].lang : 1033;
  const iconFile = ResEdit.Data.IconFile.from(fs.readFileSync(iconPath));

  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
    res.entries,
    groupId,
    groupLang,
    iconFile.icons.map(function (item) {
      return item.data;
    })
  );

  const viList = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
  if (viList.length > 0) {
    const pkg = require('./package.json');
    const appInfo = context.packager.appInfo;
    const vi = viList[0];
    const langs = vi.getAllLanguagesForStringValues();
    const langObj = langs.length > 0 ? langs[0] : { lang: 1033, codepage: 1200 };
    const [major, minor, patch, build] = parseVersionParts(pkg.version || appInfo.version);

    vi.setFileVersion(major, minor, patch, build, langObj.lang);
    vi.setProductVersion(major, minor, patch, build, langObj.lang);
    vi.setStringValues(langObj, {
      ProductName: appInfo.productName || 'Gestão de Pessoas',
      FileDescription: pkg.description || appInfo.description || appInfo.productName || 'Gestão de Pessoas',
      CompanyName: pkg.author || appInfo.companyName || '',
      InternalName: productFilename,
      OriginalFilename: `${productFilename}.exe`,
      LegalCopyright: appInfo.copyright || `© ${new Date().getFullYear()} ${pkg.author || ''}`.trim()
    });
    vi.outputToResourceEntries(res.entries);
  }

  res.outputResource(exe);
  const newBinary = Buffer.from(exe.generate());
  const tmpPath = `${exePath}.tmp`;
  fs.writeFileSync(tmpPath, newBinary);
  fs.renameSync(tmpPath, exePath);

  console.log(`Embedded app icon into ${exePath}`);
};
