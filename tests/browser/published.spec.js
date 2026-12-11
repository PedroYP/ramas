import { expect, test } from '@playwright/test';

test.use({trace:'off'});

test('a published family opens from the home page and compares the clinicians’ finding with Ramas', async ({page}) => {
  await page.goto('/');
  await page.locator('.chip-button[data-id="pub-li-2019"]').click();
  const card = page.locator('.published-card').first();
  await expect(card).toContainText('Four generations with BRCA1');
  await expect(card).toContainText('7 of 7 relatives who tested positive are on the proband’s notice list');
  await expect(card.locator('.published-carriers li.listed')).toHaveCount(7);
  await expect(card.getByRole('link', {name:/Li W, Li L, Wu M/})).toHaveAttribute('href', 'https://doi.org/10.1186/s13053-019-0126-4');
  await page.getByRole('tab', {name:/^Signals/}).click();
  await expect(page.locator('.signal-item[data-signal="hboc-fhs7"]')).toBeVisible();
  // The cousins in Cai's family are third-degree: the card says how they are reached.
  await page.locator('[data-popover="families"] > summary').click();
  await page.getByRole('group', {name:'Families', exact:true}).getByRole('button', {name:/three generations/}).click();
  await expect(page.locator('.published-card').first().locator('li.beyond')).toHaveCount(2);
});

test('the intake assistant turns a written history into a new tree that the rules read', async ({page}) => {
  // The provider is simulated: no request leaves the test, and the key is a test value.
  await page.route('https://api.deepseek.com/chat/completions', route => route.fulfill({json:{choices:[{finish_reason:'stop', message:{role:'assistant', content:JSON.stringify({
    format:'ramas-pedigree/1', title:'Colon cancer in three generations', asOfYear:2026, proband:'proband',
    people:[
      {id:'proband', role:'Proband', sex:'m', age:39}, {id:'mother', role:'Mother', sex:'f', age:61}, {id:'father', role:'Father', sex:'m', age:70},
      {id:'sister', role:'Sister', sex:'f', age:31}, {id:'uncle', role:'Maternal uncle', sex:'m', deceased:true, ageAtDeath:30},
      {id:'grandmother', role:'Maternal grandmother', sex:'f', deceased:true, ageAtDeath:58}, {id:'grandfather', role:'Maternal grandfather', sex:'m', deceased:true, ageAtDeath:60},
    ],
    parents:[{parent:'mother', child:'proband'}, {parent:'father', child:'proband'}, {parent:'mother', child:'sister'}, {parent:'father', child:'sister'},
      {parent:'grandmother', child:'mother'}, {parent:'grandfather', child:'mother'}, {parent:'grandmother', child:'uncle'}, {parent:'grandfather', child:'uncle'}],
    partners:[['mother', 'father'], ['grandmother', 'grandfather']],
    history:[{person:'proband', condition:'colon cancer', onsetAge:39}, {person:'mother', condition:'colon cancer', onsetAge:41},
      {person:'mother', condition:'endometrial cancer', onsetAge:50}, {person:'uncle', condition:'colon cancer', onsetAge:29},
      {person:'grandmother', condition:'ovarian cancer', onsetAge:42}, {person:'grandmother', condition:'colon cancer', onsetAge:57}],
    paper:{syndrome:null},
  })}}], usage:{prompt_tokens:900, completion_tokens:400}}}));
  await page.goto('/#family');
  await page.getByRole('button', {name:'Open menu'}).click();
  await page.getByRole('button', {name:'Create a family from text'}).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', {name:'Use an example note'}).click();
  await expect(dialog.locator('textarea[name=text]')).toHaveValue(/colon cancer diagnosed at 39/);
  await dialog.locator('select[name=provider]').selectOption('deepseek');
  await expect(dialog.locator('input[name=model]')).toHaveValue('deepseek-chat');
  await dialog.locator('input[name=key]').fill('test-key');
  await dialog.getByRole('button', {name:'Read the family'}).click();
  await expect(dialog.getByRole('heading', {name:'Colon cancer in three generations'})).toBeVisible();
  await expect(dialog.locator('.intake-people li')).toHaveCount(7);
  await dialog.getByRole('button', {name:'Create this tree'}).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.locator('.genealogy .person-node')).toHaveCount(7);
  await page.getByRole('tab', {name:/^Signals/}).click();
  await expect(page.locator('.signal-item[data-signal="lynch-amsterdam-ii"]')).toBeVisible();
});
