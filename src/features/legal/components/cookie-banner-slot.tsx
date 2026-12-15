import type { ComponentType } from "react";
import type { SlotContext } from "@/shared/lib/modules/slots";
import { logger } from "@/shared/lib/logger";
import { legalSettings } from "../legal-settings";
import { CookieBanner } from "./cookie-banner";

let invalidConfigReported = false;

function reportInvalidConfigOnce(error: Error): void {
  if (invalidConfigReported) {
    return;
  }
  invalidConfigReported = true;
  logger.error("Invalid legal config", { error });
}

const CookieBannerSlot: ComponentType<SlotContext<"app.root">> =
  function CookieBannerSlot() {
    if (legalSettings.error !== null) {
      reportInvalidConfigOnce(legalSettings.error);
      return null;
    }
    return <CookieBanner privacyHref="/privacy" />;
  };

export default CookieBannerSlot;
