/**
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 * @NModuleScope SameAccount
 *
 * Login-free purchase order approval from an email link.
 *
 * GET  shows the PO summary with Approve and Reject buttons, after checking the signed link.
 * POST checks the link again, confirms the PO is still pending, then approves or rejects it.
 *
 * Deploy with "Available Without Login" and audience limited as your policy requires.
 * Build the link with lib/approval_link.buildUrl(poId) in the script that sends the email.
 */
define(['N/ui/serverWidget', 'N/record', 'N/search', 'N/format', '../lib/approval_link', '../lib/error_logger'],
    (serverWidget, record, search, format, approvalLink, errorLogger) => {
        const STATUS = { PENDING: '1', APPROVED: '2', REJECTED: '3' };

        const message = (title, text) => {
            const form = serverWidget.createForm({ title, hideNavBar: true });
            const field = form.addField({ id: 'custpage_msg', type: serverWidget.FieldType.INLINEHTML, label: ' ' });
            field.defaultValue = `<p style="font-size:14px">${text}</p>`;
            return form;
        };

        const loadPending = (id) => {
            const po = search.lookupFields({
                type: search.Type.PURCHASE_ORDER,
                id,
                columns: ['tranid', 'entity', 'total', 'approvalstatus', 'memo'],
            });
            const status = po.approvalstatus && po.approvalstatus[0] ? po.approvalstatus[0].value : '';
            return { po, pending: status === STATUS.PENDING };
        };

        const showForm = (params) => {
            const { po, pending } = loadPending(params.id);
            if (!pending) return message('Already processed', `Purchase order ${po.tranid} is no longer waiting for approval.`);

            const form = serverWidget.createForm({ title: `Approve purchase order ${po.tranid}`, hideNavBar: true });
            const summary = form.addField({ id: 'custpage_summary', type: serverWidget.FieldType.INLINEHTML, label: ' ' });
            const vendor = po.entity && po.entity[0] ? po.entity[0].text : '';
            const total = format.format({ value: po.total, type: format.Type.CURRENCY });
            summary.defaultValue = `<p><b>Vendor:</b> ${vendor}<br><b>Total:</b> ${total}<br><b>Memo:</b> ${po.memo || '-'}</p>`;

            ['id', 'exp', 'sig'].forEach((name) => {
                const hidden = form.addField({ id: `custpage_${name}`, type: serverWidget.FieldType.TEXT, label: name });
                hidden.updateDisplayType({ displayType: serverWidget.FieldDisplayType.HIDDEN });
                hidden.defaultValue = params[name];
            });
            const action = form.addField({ id: 'custpage_action', type: serverWidget.FieldType.SELECT, label: 'Decision' });
            action.addSelectOption({ value: 'approve', text: 'Approve' });
            action.addSelectOption({ value: 'reject', text: 'Reject' });
            form.addSubmitButton({ label: 'Submit decision' });
            return form;
        };

        const decide = (params) => {
            const { po, pending } = loadPending(params.id);
            if (!pending) return message('Already processed', `Purchase order ${po.tranid} is no longer waiting for approval.`);

            const approve = params.action === 'approve';
            record.submitFields({
                type: record.Type.PURCHASE_ORDER,
                id: params.id,
                values: { approvalstatus: approve ? STATUS.APPROVED : STATUS.REJECTED },
                options: { ignoreMandatoryFields: true },
            });
            return message('Thank you', `Purchase order ${po.tranid} has been ${approve ? 'approved' : 'rejected'}.`);
        };

        const onRequest = (context) => {
            const req = context.request;
            const isPost = req.method === 'POST';
            const p = req.parameters;
            const params = isPost
                ? { id: p.custpage_id, exp: p.custpage_exp, sig: p.custpage_sig, action: p.custpage_action }
                : { id: p.id, exp: p.exp, sig: p.sig };

            try {
                const check = approvalLink.verify(params);
                if (!check.valid) {
                    context.response.writePage(message('Link not valid', check.reason));
                    return;
                }
                context.response.writePage(isPost ? decide(params) : showForm(params));
            } catch (e) {
                errorLogger.logError({ error: e, stage: isPost ? 'post' : 'get', recordType: 'purchaseorder', recordId: params.id });
                context.response.writePage(message('Something went wrong', 'Please contact the finance team.'));
            }
        };

        return { onRequest };
    });
