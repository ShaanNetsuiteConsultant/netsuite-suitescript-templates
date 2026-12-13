/**
 * @NApiVersion 2.1
 * @NScriptType MapReduceScript
 * @NModuleScope SameAccount
 *
 * Map/Reduce starter for high-volume processing driven by a saved search.
 *
 *  getInputData  loads the saved search named in the script parameter
 *  map           groups result rows by a key (here: the customer on the transaction)
 *  reduce        processes each group once (here: stamps a "processed" checkbox)
 *  summarize     logs every input, map and reduce error to the error log record
 *
 * Script parameter: custscript_mrsp_search_id (Free-Form Text) - saved search ID.
 * The search should return transactions with an "entity" column. Replace the action in
 * reduce() with the real business logic, such as creating invoices or vendor bills.
 */
define(['N/search', 'N/record', 'N/runtime', 'N/log', '../lib/error_logger'],
    (search, record, runtime, log, errorLogger) => {
        const PROCESSED_FIELD = 'custbody_mrsp_processed';

        const getInputData = () => {
            const searchId = runtime.getCurrentScript().getParameter({ name: 'custscript_mrsp_search_id' });
            if (!searchId) throw { name: 'MISSING_PARAMETER', message: 'Set custscript_mrsp_search_id on the deployment.' };
            return search.load({ id: searchId });
        };

        const map = (context) => {
            const row = JSON.parse(context.value);
            const entity = row.values && row.values.entity;
            const key = entity && entity.value ? entity.value : `no-entity-${row.id}`;
            context.write({ key, value: { id: row.id, type: row.recordType } });
        };

        const reduce = (context) => {
            const rows = context.values.map((v) => JSON.parse(v));
            rows.forEach((row) => {
                record.submitFields({
                    type: row.type,
                    id: row.id,
                    values: { [PROCESSED_FIELD]: true },
                    options: { enableSourcing: false, ignoreMandatoryFields: true },
                });
            });
            context.write({ key: context.key, value: rows.length });
        };

        const summarize = (summary) => {
            if (summary.inputSummary.error) {
                errorLogger.logError({ error: summary.inputSummary.error, stage: 'getInputData' });
            }
            summary.mapSummary.errors.iterator().each((key, error) => {
                errorLogger.logError({ error: JSON.parse(error), stage: 'map', recordId: key });
                return true;
            });
            summary.reduceSummary.errors.iterator().each((key, error) => {
                errorLogger.logError({ error: JSON.parse(error), stage: 'reduce', recordId: key });
                return true;
            });

            let processed = 0;
            summary.output.iterator().each((key, value) => {
                processed += Number(value);
                return true;
            });
            log.audit({
                title: 'Map/Reduce finished',
                details: `Records processed: ${processed}. Usage: ${summary.usage}. Yields: ${summary.yields}.`,
            });
        };

        return { getInputData, map, reduce, summarize };
    });
