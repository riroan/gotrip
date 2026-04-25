// NativeWind v4: Metro 가 global.css 를 빌드 타임에 읽어 RN 스타일로 변환.
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);

module.exports = withNativeWind(config, { input: "./global.css" });
