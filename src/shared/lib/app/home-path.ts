import gatoConfig from "@/gato.config";
import type { GatoConfig } from "@/shared/lib/modules/gato-config";
import { DEFAULT_HOME_PATH } from "@/shared/lib/modules/gato-config-app";

export function homePathOf(config: GatoConfig): string {
  return config.app?.homePath ?? DEFAULT_HOME_PATH;
}

export function homePath(): string {
  return homePathOf(gatoConfig);
}
