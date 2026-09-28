const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, dependencies = {}) {
    const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
    }).outputText;
    const exports = {};
    vm.runInNewContext(output, { exports, require: (name) => dependencies[name] });
    return exports;
}

const validation = load('webapp/ext/model/BulkValidation.ts');
const entry = { Bukrs: '1000', Knttp: 'K', Saknr: '400000' };

test('required fields, whitespace, lengths and duplicate keys are rejected', () => {
    assert.equal(validation.validateEntries([entry]).length, 0);
    assert.equal(validation.validateEntries([{ ...entry, Bukrs: '   ' }])[0].reason, 'required');
    assert.equal(validation.validateEntries([{ ...entry, Knttp: 'KK' }])[0].reason, 'length');
    assert.equal(validation.validateEntries([entry, { ...entry }])[0].reason, 'duplicate');
    assert.equal(validation.validateEntries([entry, { ...entry, Bukrs: '2000' }]).length, 0);
});

function setup(contexts) {
    const errors = [];
    const calls = [];
    class State {
        constructor(data) { this.data = data; }
        getProperty(path) { return this.data[path.slice(1)]; }
        setProperty(path, value) { this.data[path.slice(1)] = value; }
    }
    const Controller = load('webapp/ext/controller/BulkEntry.controller.ts', {
        'sap/ui/core/mvc/Controller': { default: class {} },
        'sap/ui/model/json/JSONModel': { default: State },
        'sap/m/MessageBox': { default: { error: (...args) => errors.push(args) } },
        'sap/m/MessageToast': { default: { show() {} } },
        'sap/ui/core/Messaging': { default: { getMessageModel: () => ({ getData: () => [] }) } },
        '../model/BulkValidation': validation
    }).default;
    const controller = new Controller();
    controller.pending = contexts;
    controller.text = (key) => key;
    controller.model = () => ({ submitBatch: async () => calls.push('submit') });
    controller.binding = () => ({
        refresh: () => calls.push('refresh'),
        create: (data) => ({ ...context(data.Bukrs, true), getObject: () => data })
    });
    controller.action = async (context, action) => calls.push(`${context.id}:${action}`);
    return { controller, calls, errors };
}

function context(id, transient = false) {
    return {
        id, getObject: () => ({ ...entry, Bukrs: id }), isTransient: () => transient,
        delete: async () => {}, created: () => undefined
    };
}

test('empty rows are rejected before any server write', async () => {
    const row = context('');
    const { controller, calls, errors } = setup([row]);
    await controller.onSave();
    assert.equal(calls.length, 0);
    assert.equal(errors.length, 1);
    assert.equal(controller.pending.length, 1);
});

test('failed POSTs do not hang or activate transient rows', async () => {
    const { controller, calls, errors } = setup([context('1000', true)]);
    await controller.onSave();
    assert.deepEqual(calls, ['submit']);
    assert.equal(errors.length, 1);
    assert.equal(controller.pending.length, 1);
    assert.equal(controller.state.getProperty('/busy'), false);
});

test('all rows are prepared and activated, then removed from pending work', async () => {
    const { controller, calls } = setup([context('1000'), context('2000')]);
    await controller.onSave();
    assert.deepEqual(calls, ['submit', '1000:Prepare', '1000:Activate', '2000:Prepare', '2000:Activate', 'refresh']);
    assert.equal(controller.pending.length, 0);
});

test('duplicate POST followed by a single-field correction resends every field', async () => {
    const { controller, errors } = setup([context('1000', true)]);
    const payloads = [];
    let submitted = 0;
    let canceled = 0;
    controller.binding = () => ({
        refresh() {},
        create(data) {
            payloads.push({ ...data });
            const row = {
                id: data.Bukrs,
                data: { ...data },
                transient: true,
                isTransient() { return this.transient; },
                getObject() { return this.data; },
                created: () => undefined,
                delete: async () => { canceled++; }
            };
            return row;
        }
    });
    controller.model = () => ({
        submitBatch: async () => {
            if (++submitted === 2) {
                controller.pending.forEach((row) => { row.transient = false; });
            }
        }
    });
    await controller.onSave();
    assert.equal(errors.length, 1);
    controller.pending[0].data.Saknr = '500000';
    await controller.onSave();
    assert.deepEqual(payloads[1], {
        Bukrs: '1000', Knttp: 'K', Saknr: '500000', IsActiveEntity: false
    });
    assert.equal(canceled, 1);
    assert.equal(controller.pending.length, 0);
});

test('retry after partial activation never recreates or reactivates successful rows', async () => {
    const { controller, calls, errors } = setup([context('1000'), context('2000')]);
    let fail = true;
    controller.action = async (row, action) => {
        calls.push(`${row.id}:${action}`);
        if (fail && row.id === '2000' && action === 'Activate') {
            throw new Error('Backend validation');
        }
    };
    await controller.onSave();
    assert.equal(errors.length, 1);
    assert.equal(controller.pending.length, 1);
    assert.equal(controller.pending[0].id, '2000');
    fail = false;
    await controller.onSave();
    assert.equal(calls.filter((call) => call === '1000:Activate').length, 1);
    assert.equal(controller.pending.length, 0);
});
