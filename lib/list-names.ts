/** "우유, 계란, 치약 외 2개" */
export function listNames(names: string[], max: number): string {
  const shown = names.slice(0, max).join(", ");
  return names.length > max ? `${shown} 외 ${names.length - max}개` : shown;
}
