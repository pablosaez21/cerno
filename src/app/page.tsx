import { FOLIO_SCRIPTS, FOLIO_STYLES, folioUrl, FONTS_URL } from "@/folio/files";
import { FolioPage } from "@/folio/folio-page";

// The Folio interface is plain CSS and scripts in public/folio (see src/folio/host.ts),
// so its stylesheets are linked here rather than imported. The fonts and the scripts are only
// requested early: src/folio/load.ts applies them, so a slow font server cannot hold the page.
export default function Home() {
  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      <link rel="preload" as="style" href={FONTS_URL} />
      {FOLIO_STYLES.map((f) => (
        <link key={f} rel="stylesheet" precedence="default" href={folioUrl(f)} />
      ))}
      {FOLIO_SCRIPTS.map((f) => (
        <link key={f} rel="preload" as="script" href={folioUrl(f)} />
      ))}
      <FolioPage />
    </>
  );
}
