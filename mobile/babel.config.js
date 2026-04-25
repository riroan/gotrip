// NativeWind v4: jsxImportSource 로 className prop 활성, nativewind/babel 가 처리.
// react-native-worklets 는 Reanimated 4 가 자동 등록 (worklets/plugin 별도 필요 없음).
module.exports = function (api) {
  api.cache(true);
  return {
    presets: [
      ["babel-preset-expo", { jsxImportSource: "nativewind" }],
      "nativewind/babel",
    ],
  };
};
