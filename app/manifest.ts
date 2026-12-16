import type { MetadataRoute } from "next"

import { APP_NAME } from "@/lib/app-brand"
import { APP_THEME_COLOR } from "@/lib/seo/site-origin"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    display: "browser",
    theme_color: APP_THEME_COLOR,
    background_color: "#ffffff",
    icons: [
      {
        src: "/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  }
}
