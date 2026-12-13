/**
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 *
 * Error logger: writes script and API failures to a custom record so support teams can
 * see which transaction failed, and why, without re-running the script.
 *
 * Create this custom record once (Customization > Lists, Records & Fields > Record Types):
 *   customrecord_script_error_log
 *     custrecord_sel_script       Free-Form Text  script ID
 *     custrecord_sel_deployment   Free-Form Text  deployment ID
 *     custrecord_sel_stage        Free-Form Text  where it failed (e.g. map, reduce, post)
 *     custrecord_sel_record_type  Free-Form Text  record type that failed
 *     custrecord_sel_record_id    Free-Form Text  internal or external ID that failed
 *     custrecord_sel_message      Long Text       error message
 *     custrecord_sel_details      Long Text       stack trace or request payload
 *
 * A saved search on this record ("errors in the last 24 hours, grouped by script") gives
 * support a daily list of failures to work through.
 */
define(['N/record', 'N/runtime', 'N/log'], (record, runtime, log) => {
    const RECORD_TYPE = 'customrecord_script_error_log';
    const SHORT = 300;        // Free-Form Text limit
    const LONG = 100000;      // keep Long Text values well under the field limit

    const toText = (value, max) => {
        if (value === undefined || value === null) return '';
        const text = typeof value === 'string' ? value : JSON.stringify(value);
        return text.length > max ? `${text.slice(0, max - 3)}...` : text;
    };

    const messageOf = (error) => {
        if (!error) return 'Unknown error';
        if (typeof error === 'string') return error;
        return error.message || error.name || JSON.stringify(error);
    };

    /**
     * Logs an error to the custom record and to the execution log.
     *
     * @param {Object} options
     * @param {Error|Object|string} options.error  the caught error
     * @param {string} [options.stage]             entry point or step that failed
     * @param {string} [options.recordType]        record type being processed
     * @param {string|number} [options.recordId]   ID of the record being processed
     * @param {*} [options.details]                extra context, such as the request body
     * @returns {number|null} internal ID of the log record, or null if logging failed
     */
    const logError = (options = {}) => {
        const { error, stage = '', recordType = '', recordId = '', details } = options;
        const script = runtime.getCurrentScript();
        const message = messageOf(error);

        log.error({ title: `${script.id} ${stage}`.trim(), details: message });

        try {
            const rec = record.create({ type: RECORD_TYPE });
            rec.setValue({ fieldId: 'custrecord_sel_script', value: toText(script.id, SHORT) });
            rec.setValue({ fieldId: 'custrecord_sel_deployment', value: toText(script.deploymentId, SHORT) });
            rec.setValue({ fieldId: 'custrecord_sel_stage', value: toText(stage, SHORT) });
            rec.setValue({ fieldId: 'custrecord_sel_record_type', value: toText(recordType, SHORT) });
            rec.setValue({ fieldId: 'custrecord_sel_record_id', value: toText(recordId, SHORT) });
            rec.setValue({ fieldId: 'custrecord_sel_message', value: toText(message, LONG) });
            rec.setValue({ fieldId: 'custrecord_sel_details', value: toText(details || (error && error.stack), LONG) });
            return rec.save({ ignoreMandatoryFields: true });
        } catch (e) {
            // Logging must never break the script that called it.
            log.error({ title: 'error_logger could not save', details: `${e.message} | original: ${message}` });
            return null;
        }
    };

    return { logError };
});
