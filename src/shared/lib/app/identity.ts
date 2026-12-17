import type { Metadata } from "next";
import gatoConfig from "@/gato.config";
import { project } from "@/shared/config/project";
import type { GatoConfig } from "@/shared/lib/modules/gato-config";
import type { GatoImage } from "@/shared/lib/modules/gato-config-app";

export function appNameOf(config: GatoConfig, fallback: string): string {
  return config.app?.name ?? fallback;
}

export function appName(): string {
  return appNameOf(gatoConfig, project.name);
}

interface AppMetadataInput {
  config: GatoConfig;
  fallbackName: string;
  locale: string;
  defaultLocale: string;
  appUrl: string;
}

function descriptionFor(
  description: NonNullable<GatoConfig["app"]>["description"],
  locale: string,
  defaultLocale: string,
): string | undefined {
  if (typeof description === "string" || description === undefined) {
    return description;
  }
  const texts: Record<string, string | undefined> = description;
  return texts[locale] ?? texts[defaultLocale];
}

function iconEntry(image: GatoImage) {
  return [{ url: image.src, sizes: `${image.width}x${image.height}` }];
}

export function appMetadataOf(input: AppMetadataInput): Metadata {
  const { config, fallbackName, locale, defaultLocale, appUrl } = input;
  const name = appNameOf(config, fallbackName);
  const app = config.app ?? {};
  const description = descriptionFor(app.description, locale, defaultLocale);
  const { icon, apple } = app.icons ?? {};
  const ogImage = app.openGraph?.image;
  return {
    title: { default: name, template: app.titleTemplate ?? `%s · ${name}` },
    ...(description === undefined ? {} : { description }),
    metadataBase: new URL(appUrl),
    ...(icon || apple
      ? {
          icons: {
            ...(icon ? { icon: iconEntry(icon) } : {}),
            ...(apple ? { apple: iconEntry(apple) } : {}),
          },
        }
      : {}),
    ...(ogImage
      ? {
          openGraph: {
            siteName: name,
            images: [
              {
                url: ogImage.src,
                width: ogImage.width,
                height: ogImage.height,
                alt: ogImage.alt ?? name,
              },
            ],
          },
        }
      : {}),
  };
}
