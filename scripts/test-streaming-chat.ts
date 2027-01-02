import assert from 'node:assert';
import { extractCompleteSentences, parseSseBlock } from '../src/services/streamingChat';

let out = extractCompleteSentences('Okay, I found it. The next part is still');
assert.deepEqual(out.sentences, ['Okay, I found it.']);
assert.equal(out.rest, 'The next part is still');

out = extractCompleteSentences('Dr. Lee paid 3.50 dollars. Done!');
assert.deepEqual(out.sentences, ['Dr. Lee paid 3.50 dollars.', 'Done!']);
assert.equal(out.rest, '');

out = extractCompleteSentences('One short thought', true);
assert.deepEqual(out.sentences, ['One short thought']);

assert.deepEqual(parseSseBlock('event: delta\ndata: {"delta":"Hi"}'), { event: 'delta', data: { delta: 'Hi' } });
assert.equal(parseSseBlock('data: [DONE]')?.event, 'done');
console.log('Streaming chat tests passed.');
