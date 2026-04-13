"use strict";
/**
 * Maps internal SnapSell categories to Kleinanzeigen.de category IDs.
 *
 * Kleinanzeigen category IDs are numeric and used in the URL path when
 * creating a listing, e.g. /p-anzeige-aufgeben-schritt2.html?catId=161
 *
 * These can be found by browsing Kleinanzeigen.de and inspecting the
 * category URLs.  Update this file when adding new categories.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.CONDITION_MAP = exports.CATEGORY_MAP = void 0;
exports.resolveCategory = resolveCategory;
exports.resolveCondition = resolveCondition;
exports.CATEGORY_MAP = {
    // Electronics
    Elektronik: { id: 161, name: 'Elektronik', path: ['Elektronik'] },
    Smartphones: { id: 163, name: 'Handys & Telefonie', path: ['Elektronik', 'Handys & Telefonie'] },
    Laptop: { id: 228, name: 'Notebooks', path: ['Elektronik', 'Computer', 'Notebooks'] },
    Computer: { id: 224, name: 'Computer', path: ['Elektronik', 'Computer'] },
    Tablet: { id: 229, name: 'Tablets & Reader', path: ['Elektronik', 'Tablets & Reader'] },
    Kamera: { id: 247, name: 'Foto', path: ['Elektronik', 'Foto'] },
    TV: { id: 207, name: 'TV & Video', path: ['Elektronik', 'TV, Video & Audio', 'TV & Video'] },
    Audio: { id: 212, name: 'Audio & HiFi', path: ['Elektronik', 'TV, Video & Audio', 'Audio & HiFi'] },
    Spielkonsole: { id: 294, name: 'Spielekonsolen & Zubehör', path: ['Elektronik', 'Konsolen & Zubehör'] },
    // Clothing
    Kleidung: { id: 50, name: 'Kleidung & Accessoires', path: ['Mode & Beauty'] },
    'Damen-Kleidung': { id: 51, name: 'Damen', path: ['Mode & Beauty', 'Damen'] },
    'Herren-Kleidung': { id: 52, name: 'Herren', path: ['Mode & Beauty', 'Herren'] },
    Schuhe: { id: 53, name: 'Schuhe', path: ['Mode & Beauty', 'Schuhe'] },
    // Home & Living
    Möbel: { id: 80, name: 'Wohnen & Garten', path: ['Wohnen & Garten', 'Möbel'] },
    Küche: { id: 83, name: 'Küche & Esszimmer', path: ['Wohnen & Garten', 'Küche & Esszimmer'] },
    Deko: { id: 96, name: 'Dekoration & Accessoires', path: ['Wohnen & Garten', 'Dekoration & Accessoires'] },
    // Books & Media
    Bücher: { id: 76, name: 'Bücher & Zeitschriften', path: ['Bücher, Filme, Musik & Spiele', 'Bücher & Zeitschriften'] },
    Musik: { id: 78, name: 'Musik', path: ['Bücher, Filme, Musik & Spiele', 'Musik'] },
    Spiele: { id: 303, name: 'Spiele & Spielzeug', path: ['Spielzeug & Kinderbedarf', 'Spielzeug'] },
    // Sports
    Sport: { id: 68, name: 'Sport & Freizeit', path: ['Sport & Freizeit'] },
    Fahrrad: { id: 69, name: 'Fahrräder', path: ['Sport & Freizeit', 'Fahrräder & Zubehör'] },
    // Kids
    Kinderwagen: { id: 44, name: 'Kinderwagen', path: ['Spielzeug & Kinderbedarf', 'Kinderwagen & Buggys'] },
    // Miscellaneous — used as fallback
    Sonstiges: { id: 12, name: 'Sonstiges', path: ['Sonstiges'] },
};
/** Returns the KaCategory for a given internal category name, falling back to Sonstiges. */
function resolveCategory(internalCategory) {
    if (!internalCategory)
        return exports.CATEGORY_MAP['Sonstiges'];
    return exports.CATEGORY_MAP[internalCategory] ?? exports.CATEGORY_MAP['Sonstiges'];
}
/**
 * Map internal condition keys to Kleinanzeigen dropdown option text.
 * Labels confirmed via Playwright codegen (getByTestId('scrollable-content').getByText(...))
 */
exports.CONDITION_MAP = {
    new: 'Neu',
    'like-new': 'Sehr Gut',
    good: 'Sehr Gut',
    fair: 'Gut',
    poor: 'Akzeptabel',
};
function resolveCondition(internalCondition) {
    if (!internalCondition)
        return 'Sehr gut';
    return exports.CONDITION_MAP[internalCondition] ?? 'Sehr gut';
}
