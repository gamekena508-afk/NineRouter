import test from 'node:test';
import assert from 'node:assert/strict';
import {getCapabilitiesForModel} from '../../open-sse/providers/capabilities.js';
import {getThinkingLevels} from '../../open-sse/providers/thinkingLevels.js';

test('Codex catalog metadata preserves model-specific context',()=>{
 assert.equal(getCapabilitiesForModel('codex','gpt-6-luna').contextWindow,272000);
 assert.equal(getCapabilitiesForModel('codex','gpt-6.2-sol').contextWindow,500000);
 assert.equal(getCapabilitiesForModel('codex','gpt-6.3-astra').contextWindow,272000);
});
test('thinking levels are specific to the provider format',()=>{
 assert.deepEqual(getThinkingLevels('codex','gpt-6-luna'),['none','minimal','low','medium','high','xhigh']);
 assert.deepEqual(getThinkingLevels('gemini','gemini-4-hydrogen'),['minimal','low','medium','high']);
 assert.deepEqual(getThinkingLevels('nvidia','moonshotai/kimi-k3.1-pro'),['low','medium','high','max']);
});
