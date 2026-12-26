/**
 * Signs Android release builds with CashBook's own upload key instead of the shared
 * debug key, and survives `expo prebuild` (which regenerates the android/ folder).
 *
 * The key and its passwords are NOT in the repo. The build reads a properties file:
 *   1. the path in the CASHBOOK_SIGNING_PROPERTIES environment variable, or
 *   2. ../keys/cashbook-release.properties next to the project folder.
 * It needs storeFile, storePassword, keyAlias and keyPassword. Without that file the
 * release build falls back to the debug key and prints a warning, so anyone can
 * still build and test.
 */
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// cashbook-release-signing';

const LOADER = `
${MARKER}
def cashbookSigning = new Properties()
def cashbookSigningFile = file(System.getenv('CASHBOOK_SIGNING_PROPERTIES') ?: "\${rootDir}/../../keys/cashbook-release.properties")
if (cashbookSigningFile.exists()) {
    cashbookSigningFile.withInputStream { cashbookSigning.load(it) }
} else {
    logger.warn("CashBook: no release key at \${cashbookSigningFile}; release build will use the debug key.")
}
def cashbookHasKey = cashbookSigning.getProperty('storeFile') != null
`;

const RELEASE_CONFIG = `
        release {
            if (cashbookHasKey) {
                storeFile file(cashbookSigning.getProperty('storeFile'))
                storePassword cashbookSigning.getProperty('storePassword')
                keyAlias cashbookSigning.getProperty('keyAlias')
                keyPassword cashbookSigning.getProperty('keyPassword')
            }
        }`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (src.includes(MARKER)) return cfg;

    // 1. Load the properties before the android { } block
    src = src.replace(/\nandroid \{/, `${LOADER}\nandroid {`);

    // 2. The release build type (inside buildTypes) uses the key when it is present.
    //    Done before step 3 so the new signing block below can't be matched by mistake.
    src = src.replace(
      /(buildTypes \{[\s\S]*?\n\s+release \{[\s\S]*?)signingConfig signingConfigs\.debug/,
      '$1signingConfig cashbookHasKey ? signingConfigs.release : signingConfigs.debug'
    );

    // 3. Add a "release" signing config next to the generated "debug" one
    src = src.replace(/signingConfigs \{\n(\s+)debug \{([\s\S]*?)\n\1\}/, (m) => `${m}${RELEASE_CONFIG}`);

    if (!src.includes('cashbookHasKey ? signingConfigs.release') || !src.includes('if (cashbookHasKey) {')) {
      throw new Error('withReleaseSigning: could not find the release build type in app/build.gradle');
    }
    cfg.modResults.contents = src;
    return cfg;
  });
};
