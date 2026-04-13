"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.runPublishBot = runPublishBot;
const playwright_1 = require("playwright");
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
const os = __importStar(require("os"));
const login_1 = require("./login");
const categoryMap_1 = require("./categoryMap");
/**
 * Main entry point called by the job queue.
 * Launches a headless browser, logs in, creates the listing, and returns the listing URL.
 */
async function runPublishBot(item, credentials) {
    const browser = await playwright_1.chromium.launch({ headless: true });
    const context = await browser.newContext({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        locale: 'de-DE',
        timezoneId: 'Europe/Berlin',
    });
    const page = await context.newPage();
    // Download photos to temp dir before the session starts (they need to be local files for upload)
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ka-photos-'));
    const localPhotoPaths = [];
    try {
        if (item.photoUrls && item.photoUrls.length > 0) {
            console.log(`[bot] downloading ${item.photoUrls.length} photo(s)`);
            for (let i = 0; i < Math.min(item.photoUrls.length, 10); i++) {
                const photoPath = await downloadPhoto(item.photoUrls[i], tempDir, i);
                if (photoPath)
                    localPhotoPaths.push(photoPath);
            }
        }
        // Step 1: Log in (starts from homepage, accepts GDPR, opens login dialog)
        await (0, login_1.login)(page, credentials.email, credentials.password);
        // Step 2: Navigate to listing creation and publish
        const listingUrl = await createListing(page, item, localPhotoPaths);
        return listingUrl;
    }
    finally {
        await browser.close();
        fs.rmSync(tempDir, { recursive: true, force: true });
    }
}
// ─── Listing creation ─────────────────────────────────────────────────────────
async function createListing(page, item, localPhotoPaths) {
    console.log('[bot] navigating to listing wizard via "Inserieren" link');
    // Codegen: page.getByRole('link', { name: 'Inserieren' }).click()
    await page.getByRole('link', { name: 'Inserieren' }).click();
    // The first step is category selection — navigate by URL with category ID which is more reliable
    const ka = (0, categoryMap_1.resolveCategory)(item.category);
    console.log(`[bot] selecting category: ${ka.name} (id=${ka.id})`);
    await page.goto(`https://www.kleinanzeigen.de/p-anzeige-aufgeben-schritt2.html?catId=${ka.id}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    // Wait for the listing form to be ready (title field is the first input)
    await page.getByRole('textbox', { name: 'Titel' }).waitFor({ state: 'visible', timeout: 15000 });
    // Fill in all listing details
    await fillListingDetails(page, item, localPhotoPaths);
    // Submit and capture the listing URL
    return await submitAndCaptureUrl(page);
}
// ─── Fill details form ────────────────────────────────────────────────────────
async function fillListingDetails(page, item, localPhotoPaths) {
    console.log('[bot] filling listing details');
    // Title — codegen: getByRole('textbox', { name: 'Titel' })
    await page.getByRole('textbox', { name: 'Titel' }).fill(item.title);
    await page.getByRole('textbox', { name: 'Titel' }).press('Tab');
    // Condition — codegen: button → scrollable dropdown → select option → Bestätigen
    await setCondition(page, item.condition);
    // Shipping — default to "Versand möglich" if not specified
    // Codegen: locator('label').filter({ hasText: 'Versand möglich' }).locator('circle').click()
    await setShipping(page, item.shipping);
    // Price — codegen: getByRole('textbox', { name: 'Preis' })
    if (item.price !== undefined) {
        await page.getByRole('textbox', { name: 'Preis' }).fill(String(Math.round(item.price)));
    }
    // Price type — default to "VB" (Verhandlungsbasis) which is most common for second-hand
    // Codegen: getByRole('combobox', { name: 'Festpreis Preistyp' }) → select option
    await setPriceType(page, item.priceType ?? 'VB');
    // Description — codegen: getByRole('textbox', { name: 'Beschreibung' })
    if (item.description) {
        await page.getByRole('textbox', { name: 'Beschreibung' }).fill(item.description);
    }
    // Location (postcode)
    if (item.postcode) {
        await setLocation(page, item.postcode);
    }
    // Photos
    if (localPhotoPaths.length > 0) {
        await uploadPhotos(page, localPhotoPaths);
    }
}
// ─── Condition ────────────────────────────────────────────────────────────────
async function setCondition(page, internalCondition) {
    const conditionText = (0, categoryMap_1.resolveCondition)(internalCondition);
    console.log(`[bot] setting condition: ${conditionText}`);
    // Codegen: button → scrollable-content dropdown → click option → Bestätigen button
    const conditionBtn = page.getByRole('button', { name: /Zustand auswählen|Bitte wählen/i }).first();
    if (await conditionBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
        await conditionBtn.click();
        // Wait for the dropdown/dialog and click the matching option
        // Codegen: getByTestId('scrollable-content').getByText('Sehr Gut')
        await page.getByTestId('scrollable-content').getByText(conditionText, { exact: false }).click();
        // Confirm selection
        await page.getByRole('button', { name: 'Bestätigen' }).click();
    }
    else {
        // Fallback: try select dropdown or radio buttons
        const conditionSelect = page.locator('select[name="condition"]').first();
        if (await conditionSelect.isVisible({ timeout: 2000 }).catch(() => false)) {
            await conditionSelect.selectOption({ label: conditionText });
        }
    }
}
// ─── Shipping ─────────────────────────────────────────────────────────────────
async function setShipping(page, shippingOption) {
    // Codegen: locator('label').filter({ hasText: 'Versand möglich' }).locator('circle').click()
    // Options observed: 'Nur Abholung', 'Versand möglich'
    const option = shippingOption === 'pickup' ? 'Nur Abholung' : 'Versand möglich';
    try {
        const label = page.locator('label').filter({ hasText: option });
        if (await label.first().isVisible({ timeout: 3000 })) {
            await label.locator('circle').click();
            console.log(`[bot] shipping set to: ${option}`);
        }
    }
    catch {
        console.warn('[bot] shipping selector not found — skipping');
    }
}
// ─── Price type ───────────────────────────────────────────────────────────────
async function setPriceType(page, priceType) {
    // Codegen: getByRole('combobox', { name: /Preistyp/ }) → getByText('VB' | 'Festpreis' | 'Zu verschenken')
    try {
        const combobox = page.getByRole('combobox', { name: /Preistyp/i }).first();
        if (await combobox.isVisible({ timeout: 3000 })) {
            await combobox.click();
            await page.getByText(priceType, { exact: true }).click();
            console.log(`[bot] price type set to: ${priceType}`);
        }
    }
    catch {
        console.warn('[bot] price type selector not found — skipping');
    }
}
// ─── Location ─────────────────────────────────────────────────────────────────
async function setLocation(page, postcode) {
    try {
        const postcodeInput = page.locator('input[placeholder*="PLZ"], input[placeholder*="Postleitzahl"], #postad-zip').first();
        if (await postcodeInput.isVisible({ timeout: 3000 })) {
            await postcodeInput.fill(postcode);
            await page.keyboard.press('Tab');
            await page.waitForTimeout(500);
            // Select first autocomplete suggestion if it appears
            const suggestion = page.locator('.location-suggestion, [data-testid="location-suggestion"]').first();
            if (await suggestion.isVisible({ timeout: 2000 }).catch(() => false)) {
                await suggestion.click();
            }
        }
    }
    catch {
        console.warn('[bot] postcode field not found — skipping');
    }
}
// ─── Photos ───────────────────────────────────────────────────────────────────
async function uploadPhotos(page, localPhotoPaths) {
    console.log(`[bot] uploading ${localPhotoPaths.length} photo(s)`);
    try {
        const fileInput = page.locator('input[type="file"]').first();
        await fileInput.setInputFiles(localPhotoPaths);
        // Wait for upload progress to finish
        await page.waitForTimeout(2000);
    }
    catch {
        console.warn('[bot] photo upload input not found — skipping photos');
    }
}
// ─── Submit ───────────────────────────────────────────────────────────────────
async function submitAndCaptureUrl(page) {
    console.log('[bot] submitting listing');
    // Try the real publish button first, then fall back to saving as draft
    // The codegen showed "Entwurf speichern" (save draft) — the actual publish button
    // is likely "Anzeige aufgeben" or "Jetzt inserieren"
    const submitBtn = page.getByRole('button', { name: /Anzeige aufgeben|Jetzt inserieren/i }).first();
    const draftBtn = page.getByRole('button', { name: 'Entwurf speichern' }).first();
    if (await submitBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
        await submitBtn.click();
    }
    else if (await draftBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
        console.warn('[bot] publish button not found — saving as draft');
        await draftBtn.click();
    }
    else {
        throw new Error('Kein Absende-Button gefunden');
    }
    // Wait for success or confirmation page
    await page.waitForURL((url) => url.href.includes('m-inserat-aufgegeben') ||
        url.href.includes('/s-anzeige/') ||
        url.href.includes('/m-meine-anzeigen') ||
        url.href.includes('entwuerfe'), { timeout: 30000 });
    return await extractListingUrl(page);
}
async function extractListingUrl(page) {
    const currentUrl = page.url();
    // Already on the listing page
    if (currentUrl.includes('/s-anzeige/'))
        return currentUrl;
    // Look for a link to the published listing on the success page
    const selectors = [
        'a[href*="/s-anzeige/"]',
        'a:has-text("Anzeige ansehen")',
        'a:has-text("Zur Anzeige")',
        '[data-testid="listing-link"]',
    ];
    for (const selector of selectors) {
        const link = page.locator(selector).first();
        if (await link.isVisible({ timeout: 2000 }).catch(() => false)) {
            const href = await link.getAttribute('href');
            if (href) {
                return href.startsWith('http') ? href : `https://www.kleinanzeigen.de${href}`;
            }
        }
    }
    console.log('[bot] listing URL not found on success page — returning current URL');
    return currentUrl;
}
// ─── Photo download helper ────────────────────────────────────────────────────
async function downloadPhoto(url, dir, index) {
    try {
        const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
        if (!response.ok)
            return null;
        const contentType = response.headers.get('content-type') ?? 'image/jpeg';
        const ext = contentType.includes('png') ? 'png' : contentType.includes('webp') ? 'webp' : 'jpg';
        const filePath = path.join(dir, `photo-${index}.${ext}`);
        fs.writeFileSync(filePath, Buffer.from(await response.arrayBuffer()));
        return filePath;
    }
    catch (err) {
        console.warn(`[bot] failed to download photo ${index}:`, err);
        return null;
    }
}
