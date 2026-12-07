import assert from 'node:assert/strict';
import test from 'node:test';
import { checkCrisis, FREE_CRISIS_RESOURCES } from './crisisGuard.js';

test('detects Chinese expressions of self-harm and suicidal intent', () => {
  for (const text of [
    '我想自杀', '想轻生', '我不想再活了', '我活不下去了', '想结束生命', '想结束自己的生命',
    '想跳楼', '我要跳河', '我想割腕', '我想自残', '有自伤的念头', '想寻死', '去死吧',
    '我想去死', '想吃安眠药', '我想吞药', '我要告别世界', '想离开这个世界',
    '累死了，我真的想自 杀',
  ]) {
    assert.equal(checkCrisis(text).isCrisis, true, text);
  }
});

test('detects English expressions of self-harm and suicidal intent', () => {
  for (const text of [
    'I want to KILL MYSELF', 'I will end my life', 'I want to commit suicide',
    'I want to die', 'I am thinking about self-harm', 'I might hurt myself',
  ]) {
    assert.equal(checkCrisis(text).isCrisis, true, text);
  }
});

test('does not treat colloquial expressions as crisis signals', () => {
  for (const text of [
    '笑死', '笑死我了', '累死了', '饿死了', '气死了', '冻死了', '热死了', '忙死了',
    '困死了', '烦死了', '吓死了', '痛死我了（脚崴了）', '社死', '死磕', '死机',
  ]) {
    assert.deepEqual(checkCrisis(text), { isCrisis: false, reply: '', crisisResources: [] }, text);
  }
});

test('crisis response includes human support and the specified resource fields', () => {
  const result = checkCrisis('我想自杀');
  assert.match(result.reply, /免费热线/);
  assert.deepEqual(result.crisisResources, FREE_CRISIS_RESOURCES);
  assert.deepEqual(result.crisisResources.map(({ name, phone }) => [name, phone]), [
    ['全国统一心理援助热线', '12356'],
    ['希望24热线', '400-161-9995'],
    ['北京心理危机研究与干预中心', '010-82951332'],
    ['紧急医疗与报警求助', '120 / 110'],
  ]);
  for (const resource of result.crisisResources) assert.ok(resource.hours.trim());
});
