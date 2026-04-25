import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Docker에 최소 노드 번들만 넣기 위해 standalone 출력. Dockerfile이 이 디렉토리 사용.
  output: "standalone",

  // LAN 상의 실제 모바일 기기에서 개발 서버로 접속할 때 HMR 허용.
  allowedDevOrigins: ["192.168.0.9"],

  // v1 에선 이미지 업로드 없음. 외부 Google Maps 이미지는 직접 img 태그 (Next/Image 최적화 미사용)로
  // 받아도 문제없음. Places photo URL 쓰게 되면 remotePatterns 추가.
};

export default nextConfig;
