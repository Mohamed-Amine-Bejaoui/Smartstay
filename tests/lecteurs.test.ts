// Site readers on minimal pages that reproduce the real page structure (no personal data).
import { test } from "node:test";
import assert from "node:assert/strict";
import { estStudio, meubleDepuisTexte, typeDepuisTitre } from "@/providers/lecteurs/commun";
import { lecteurTayara } from "@/providers/lecteurs/tayara";
import { lecteurMubawab } from "@/providers/lecteurs/mubawab";
import { lecteurGenerique } from "@/providers/lecteurs/generique";

const APPART = "60be84bd50ab95b45b08a09c";
const VACANCES = "60be84bd50ab95b45b08a09e";

function pageTayara(ad: Record<string, unknown>): string {
  const data = { props: { pageProps: { adDetails: ad } } };
  return `<html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script></body></html>`;
}
const adTayara = (x: Record<string, unknown> = {}) => ({
  title: "Appartement S+2 à louer",
  description: "Appartement vide au 1er étage",
  price: 1200,
  subCategoryId: APPART,
  publishedOn: "2026-12-01T10:00:00.000Z",
  images: ["https://cdn.tayara.tn/aa/photo"],
  location: { governorate: "Ariana", delegation: "Ennasr" },
  adParams: [
    { label: "Type de transaction", value: "À Louer" },
    { label: "Superficie", value: "110" },
    { label: "Chambres", value: "2" },
    { label: "Salles de bains", value: "1" },
  ],
  ...x,
});
const U_TAYARA = "https://www.tayara.tn/item/abc/";

test("Tayara: a monthly rental is read completely", () => {
  const a = lecteurTayara.lire(U_TAYARA, pageTayara(adTayara()));
  assert.equal(a.transaction, "LOCATION");
  assert.equal(a.periode, "MOIS");
  assert.equal(a.prix, 1200);
  assert.equal(a.surfaceM2, 110);
  assert.equal(a.chambres, 2);
  assert.equal(a.sallesDeBain, 1);
  assert.equal(a.typeBien, "Appartement");
  assert.equal(a.gouvernorat, "Ariana");
  assert.equal(a.delegation, "Ennasr");
  assert.equal(a.meuble, false);
  assert.equal(a.imageUrl, "https://cdn.tayara.tn/aa/photo");
  assert.equal(a.retiree, false);
});

test("Tayara: the Kelibia sale is read as a sale", () => {
  const a = lecteurTayara.lire(U_TAYARA, pageTayara(adTayara({
    title: "APPARTEMENT MEUBLÉ À CITÉ BOSTEN KÉLIBIA",
    description: "À VENDRE – appartement meublé, prix : 158.000 DT",
    price: 158000,
    location: { governorate: "Nabeul", delegation: "Kélibia" },
    adParams: [{ label: "Type de transaction", value: "À Vendre" }, { label: "Superficie", value: "100" }],
  })));
  assert.equal(a.transaction, "VENTE");
  assert.equal(a.prix, 158000);
  assert.equal(a.meuble, true);
});

test("Tayara: holiday category is short-term, the title fixes the property type, sold ads are withdrawn", () => {
  assert.equal(lecteurTayara.lire(U_TAYARA, pageTayara(adTayara({ subCategoryId: VACANCES }))).periode, "NUIT");
  assert.equal(lecteurTayara.lire(U_TAYARA, pageTayara(adTayara({ title: "Villa S+4 avec jardin" }))).typeBien, "Villa");
  assert.equal(lecteurTayara.lire(U_TAYARA, pageTayara(adTayara({ sold: true }))).retiree, true);
});

test("Tayara: a page without ad data is an error", () => {
  assert.throws(() => lecteurTayara.lire(U_TAYARA, "<html><body>Not found</body></html>"));
});

function pageMubawab(offers: Record<string, unknown>, libelle = "Appartement", details = ["125 m²", "2 Chambres", "3 Salles de bains", "Terrasse 40 m²"]) {
  const ld = {
    "@type": "RealEstateListing",
    name: "S+2 en location",
    description: "Appartement dans une résidence de haut standing",
    datePosted: "2026-11-24",
    offers: {
      price: 2500,
      ...offers,
      itemOffered: {
        "@type": "Apartment",
        address: { addressLocality: "La Marsa" },
        containedInPlace: { name: "Les Jardins de Carthage" },
      },
    },
  };
  return `<html><head><meta property="og:image" content="https://www.mubawab-media.com/ad/1.jpeg">
    <script type="application/ld+json">${JSON.stringify(ld)}</script></head><body>
    <div class="adMainFeatureContent">Type de bien ${libelle}</div>
    ${details.map((d) => `<div class="adDetailFeature">${d}</div>`).join("")}</body></html>`;
}
const U_MUBAWAB = "https://www.mubawab.tn/fr/a/8458428/s-2-en-location";

test("Mubawab: a monthly rental is read completely (terrace surface ignored)", () => {
  const a = lecteurMubawab.lire(U_MUBAWAB, pageMubawab({ businessFunction: "http://purl.org/goodrelations/v1#LeaseOut", priceSpecification: { unitCode: "MON" } }));
  assert.equal(a.transaction, "LOCATION");
  assert.equal(a.periode, "MOIS");
  assert.equal(a.prix, 2500);
  assert.equal(a.surfaceM2, 125);
  assert.equal(a.chambres, 2);
  assert.equal(a.sallesDeBain, 3);
  assert.equal(a.gouvernorat, "La Marsa");
  assert.equal(a.delegation, "Les Jardins de Carthage");
  assert.equal(a.imageUrl, "https://www.mubawab-media.com/ad/1.jpeg");
});

test("Mubawab: sales, nightly prices and offices are recognised", () => {
  assert.equal(lecteurMubawab.lire(U_MUBAWAB, pageMubawab({ businessFunction: "Sell" })).transaction, "VENTE");
  assert.equal(lecteurMubawab.lire(U_MUBAWAB, pageMubawab({ businessFunction: "LeaseOut", priceSpecification: { unitCode: "DAY" } })).periode, "NUIT");
  assert.equal(lecteurMubawab.lire(U_MUBAWAB, pageMubawab({ businessFunction: "LeaseOut" }, "Bureau")).typeBien, "Autre");
  assert.equal(lecteurMubawab.lire(U_MUBAWAB, pageMubawab({ businessFunction: "LeaseOut" }, "Villa").replace("S+2 en location", "Villa en location")).typeBien, "Villa");
});

test("generic reader: keeps what it cannot confirm as unknown, detects nightly wording", () => {
  const html = (t: string) => `<html><head><meta property="og:title" content="${t}"></head></html>`;
  const a = lecteurGenerique.lire("https://exemple.tn/annonce", html("Appartement S+1 à Sousse"));
  assert.equal(a.transaction, "INCONNU");
  assert.equal(a.prix, null);
  assert.equal(a.lecture, "GENERIQUE");
  assert.equal(lecteurGenerique.lire("https://exemple.tn/a", html("Studio à louer 90 DT par nuit")).periode, "NUIT");
});

test("furnished status: 'sans meubles' means empty", () => {
  assert.equal(meubleDepuisTexte("joli appartement s+2 sans meubles pour location annuelle"), false);
  assert.equal(meubleDepuisTexte("S+2 non meublé"), false);
  assert.equal(meubleDepuisTexte("S+2 richement meublé"), true);
  assert.equal(meubleDepuisTexte("S+2 avec balcon"), null);
});

test("studios are recognised from the title", () => {
  const a = (titre: string, x = {}) => estStudio({ titre, typeBien: "Appartement", chambres: 1, ...x });
  for (const t of ["Un studio s+0 à hammam sousse", "A louer S+0 sahloul 3", "𝒔𝒕𝒖𝒅𝒊𝒐 meublé", "استديو للكراء"]) assert.equal(a(t), true, t);
  assert.equal(a("Appartement S+1 à louer"), false);
  assert.equal(a("Villa avec studio indépendant", { typeBien: "Villa" }), false);
  assert.equal(a("Appartement S+3 avec studio", { chambres: 3 }), false);
});

test("a flat filed under villas is a flat", () => {
  for (const t of ["A louer s+2 meublé à Ennasr", "S2 meublé à louer à La Marsa", "Rez de chaussée s2 à mutuelle ville", "Un bel appartement"]) assert.equal(typeDepuisTitre("Villa", t), "Appartement", t);
  for (const t of ["Villa S+4 avec jardin", "S5 à louer aux Jardins de Carthage", "etage de villa s plus 3", "Maison à louer", "Duplex Orchidée", "دار للكراء"]) assert.equal(typeDepuisTitre("Villa", t), "Villa", t);
});

test("Mubawab: the quick price reading gives the same price as the full reading", () => {
  const html = pageMubawab({ businessFunction: "LeaseOut" });
  assert.equal(lecteurMubawab.lirePrix!(html), lecteurMubawab.lire(U_MUBAWAB, html).prix);
  assert.throws(() => lecteurMubawab.lirePrix!("<html></html>"));
});
