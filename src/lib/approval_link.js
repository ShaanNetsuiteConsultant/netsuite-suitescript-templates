/**
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 *
 * Signed, expiring approval links for people who approve by email without a NetSuite login.
 *
 * The link carries the record ID, an expiry time and an HMAC-SHA256 signature made with a
 * secret stored in NetSuite (Setup > Company > API Secrets). Anyone who changes the ID or
 * the expiry breaks the signature, and the link stops working after it expires. The Suitelet
 * also refuses a record that is no longer pending, so each link can only be used once.
 *
 * API Secret script ID: custsecret_approval_link_hmac (allow it for the Suitelet and for the
 * script that sends the approval email).
 */
define(['N/crypto', 'N/encode', 'N/url'], (crypto, encode, url) => {
    const SECRET_ID = 'custsecret_approval_link_hmac';
    const SUITELET = { scriptId: 'customscript_sl_po_email_approval', deploymentId: 'customdeploy_sl_po_email_approval' };
    const DEFAULT_HOURS = 48;

    const sign = (recordId, expiresAt) => {
        const key = crypto.createSecretKey({ secret: SECRET_ID, encoding: encode.Encoding.UTF_8 });
        const hmac = crypto.createHmac({ algorithm: crypto.HashAlg.SHA256, key });
        hmac.update({ input: `${recordId}|${expiresAt}`, inputEncoding: encode.Encoding.UTF_8 });
        return hmac.digest({ outputEncoding: encode.Encoding.HEX });
    };

    // Compare without stopping at the first difference, so timing does not leak the signature.
    const safeEqual = (a, b) => {
        if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
        let diff = 0;
        for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
        return diff === 0;
    };

    /**
     * Builds the external Suitelet URL to put in the approval email.
     * @param {string|number} recordId
     * @param {number} [hours] how long the link stays valid
     * @returns {string}
     */
    const buildUrl = (recordId, hours = DEFAULT_HOURS) => {
        const expiresAt = Date.now() + hours * 60 * 60 * 1000;
        return url.resolveScript({
            scriptId: SUITELET.scriptId,
            deploymentId: SUITELET.deploymentId,
            returnExternalUrl: true,
            params: { id: String(recordId), exp: String(expiresAt), sig: sign(recordId, expiresAt) },
        });
    };

    /**
     * Checks a link's parameters.
     * @returns {{valid: boolean, reason?: string}}
     */
    const verify = ({ id, exp, sig }) => {
        if (!id || !exp || !sig) return { valid: false, reason: 'This link is incomplete.' };
        if (Number(exp) < Date.now()) return { valid: false, reason: 'This approval link has expired.' };
        if (!safeEqual(sign(id, exp), sig)) return { valid: false, reason: 'This approval link is not valid.' };
        return { valid: true };
    };

    return { buildUrl, verify };
});
