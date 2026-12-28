'use strict';

async function selectMapScope(page, scope) {
  const menu = page.locator('#org-tools');
  if (!await menu.evaluate(node => node.open)) await menu.locator('summary').click();
  await menu.getByRole('combobox', {name: '地图组织范围'}).selectOption(scope);
  if (await menu.evaluate(node => node.open)) await menu.locator('summary').click();
}

module.exports = {selectMapScope};
