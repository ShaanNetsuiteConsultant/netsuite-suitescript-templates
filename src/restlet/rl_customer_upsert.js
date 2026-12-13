/**
 * @NApiVersion 2.1
 * @NScriptType Restlet
 * @NModuleScope SameAccount
 *
 * RESTlet starter: create-or-update (upsert) a customer by external ID.
 *
 * Pattern used for inbound integrations (for example from Salesforce or a middleware such as
 * Celigo): validate the payload, match on external ID so retries never create duplicates,
 * return one consistent JSON shape, and log every failure.
 *
 * Call with OAuth 2.0 or Token-Based Authentication and Content-Type: application/json.
 *   GET  ?externalId=SF-0012          -> { success, data: { id, entityid, companyname, email } }
 *   POST { externalId, companyName, email, subsidiary }
 *                                     -> { success, data: { id, created } }
 */
define(['N/record', 'N/search', '../lib/error_logger'], (record, search, errorLogger) => {
    const ok = (data) => ({ success: true, data });
    const fail = (error) => ({
        success: false,
        error: { code: (error && error.name) || 'UNEXPECTED_ERROR', message: (error && error.message) || String(error) },
    });

    const requireFields = (body, fields) => {
        const missing = fields.filter((f) => body[f] === undefined || body[f] === null || body[f] === '');
        if (missing.length) {
            throw { name: 'MISSING_FIELDS', message: `Missing required field(s): ${missing.join(', ')}` };
        }
    };

    /** Returns the internal ID of the customer with this external ID, or null. */
    const findByExternalId = (externalId) => {
        const results = search.create({
            type: search.Type.CUSTOMER,
            filters: [['externalid', 'anyof', externalId]],
            columns: ['internalid'],
        }).run().getRange({ start: 0, end: 1 });
        return results.length ? results[0].id : null;
    };

    const get = (params) => {
        try {
            requireFields(params || {}, ['externalId']);
            const id = findByExternalId(params.externalId);
            if (!id) return fail({ name: 'NOT_FOUND', message: `No customer with external ID ${params.externalId}` });
            const values = search.lookupFields({
                type: search.Type.CUSTOMER,
                id,
                columns: ['entityid', 'companyname', 'email'],
            });
            return ok({ id, ...values });
        } catch (e) {
            errorLogger.logError({ error: e, stage: 'get', recordType: 'customer', recordId: params && params.externalId });
            return fail(e);
        }
    };

    const post = (body) => {
        try {
            requireFields(body || {}, ['externalId', 'companyName']);
            const existingId = findByExternalId(body.externalId);

            const customer = existingId
                ? record.load({ type: record.Type.CUSTOMER, id: existingId })
                : record.create({ type: record.Type.CUSTOMER });

            if (!existingId) {
                customer.setValue({ fieldId: 'externalid', value: body.externalId });
                // OneWorld accounts need a subsidiary on new customers.
                if (body.subsidiary) customer.setValue({ fieldId: 'subsidiary', value: body.subsidiary });
            }
            customer.setValue({ fieldId: 'companyname', value: body.companyName });
            if (body.email) customer.setValue({ fieldId: 'email', value: body.email });

            const id = customer.save({ ignoreMandatoryFields: false });
            return ok({ id, created: !existingId });
        } catch (e) {
            errorLogger.logError({
                error: e,
                stage: 'post',
                recordType: 'customer',
                recordId: body && body.externalId,
                details: body,
            });
            return fail(e);
        }
    };

    return { get, post };
});
