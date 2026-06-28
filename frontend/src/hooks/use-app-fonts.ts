// Load Outfit (heading) + DM Sans (body) from Google Fonts CDN at runtime
// so we don't depend on the forbidden @expo-google-fonts/* packages.

import { useFonts } from "expo-font";

const GF = "https://fonts.gstatic.com/s";

const FONT_MAP = {
  Outfit: `${GF}/outfit/v11/QGYvz_MVcBeNP4NJuktqlhhE.ttf`,
  OutfitBold: `${GF}/outfit/v11/QGYvz_MVcBeNP4NJuktqsxYE.ttf`,
  DMSans: `${GF}/dmsans/v15/rP2tp2ywxg089UriI5-g4vlH9VoD8CmcqZG40F9JadbnoEwAop4.ttf`,
  DMSansMedium: `${GF}/dmsans/v15/rP2tp2ywxg089UriI5-g4vlH9VoD8CmcqZG40F9JadbnoEwAYJ4.ttf`,
  DMSansBold: `${GF}/dmsans/v15/rP2tp2ywxg089UriI5-g4vlH9VoD8CmcqZG40F9JadbnoEwAdJ4.ttf`,
};

export const useAppFonts = (): readonly [boolean, Error | null] =>
  useFonts(FONT_MAP);
