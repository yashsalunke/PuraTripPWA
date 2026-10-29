import { expect, test } from '@playwright/test';

test('AI itinerary chats persist, reopen with context, and show full collapsible replies', async ({ page }) => {
  await page.route('**/src/contexts/PrivacyContext.tsx*', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: "export const usePrivacy = () => ({ allowed: true, user: { uid: 'synthetic-user' } });",
  }));
  await page.route('**/src/firebase/ai.ts*', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `export const createItineraryPlanningChat = (history = []) => ({
      sendMessage: async (question) => {
        window.__aiHistory = history;
        window.__aiPrompts.push(question);
        await new Promise((resolve) => setTimeout(resolve, 100));
        return { response: { text: () => question === 'Give me a detailed plan'
          ? Array.from({ length: 50 }, (_, index) => 'Day ' + (index + 1) + ': Slow walk, lunch, and free time.').join('\\n')
          : 'Suggested plan for ' + question } };
      },
    });`,
  }));
  await page.route('**/src/firebase/aiChats.ts*', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `const key = 'synthetic-ai-chats';
      const read = () => JSON.parse(sessionStorage.getItem(key) || '[]');
      const listeners = new Set();
      const publish = () => listeners.forEach((listener) => listener());
      const withDates = (chat) => ({ ...chat, updatedAt: { toMillis: () => chat.updatedAt, toDate: () => new Date(chat.updatedAt) } });
      export const newAiChatId = () => crypto.randomUUID();
      export const watchAiChats = (_uid, tripId, onChats) => {
        const listener = () => onChats(read().filter((chat) => chat.tripId === tripId).map(withDates).sort((a, b) => b.updatedAt.toMillis() - a.updatedAt.toMillis()));
        listeners.add(listener);
        listener();
        return () => listeners.delete(listener);
      };
      export const saveAiChat = async (_uid, tripId, id, messages) => {
        const chats = read().filter((chat) => chat.id !== id);
        chats.push({ id, tripId, title: messages[0].text.slice(0, 100), messages, updatedAt: Date.now() });
        sessionStorage.setItem(key, JSON.stringify(chats));
        publish();
      };
      export const deleteAiChat = async (_uid, id) => {
        sessionStorage.setItem(key, JSON.stringify(read().filter((chat) => chat.id !== id)));
        publish();
      };
      export const reportAiSafetyEvent = async () => {};`,
  }));
  await page.route('**/ai-chat-test', (route) => route.fulfill({
    contentType: 'text/html',
    body: `<div id="root"></div><script type="module">
      import React from '/node_modules/.vite/deps/react.js';
      import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';
      import ItineraryAiChat from '/src/components/ItineraryAiChat.tsx';
      window.__aiPrompts = [];
      history.replaceState(null, '', '/trip/synthetic-trip?section=itinerary');
      ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(ItineraryAiChat));
    </script>`,
  }));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/ai-chat-test');
  await expect(page.getByRole('button', { name: 'Start AI chat' })).toBeVisible();
  expect(await page.evaluate(() => (window as typeof window & { __aiPrompts: string[] }).__aiPrompts)).toEqual([]);

  await page.getByRole('button', { name: 'Start AI chat' }).click();
  await page.getByRole('textbox', { name: 'Ask about your itinerary' }).fill('Show me pornography');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText(/can’t help with pornography/)).toBeVisible();
  expect(await page.evaluate(() => (window as typeof window & { __aiPrompts: string[] }).__aiPrompts)).toEqual([]);

  await page.getByRole('textbox', { name: 'Ask about your itinerary' }).fill('Tell me a joke');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText(/I can only help with trip planning/)).toBeVisible();
  expect(await page.evaluate(() => (window as typeof window & { __aiPrompts: string[] }).__aiPrompts)).toEqual([]);

  await page.getByRole('textbox', { name: 'Ask about your itinerary' }).fill('Plan two days in Jaipur');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Suggested plan for Plan two days in Jaipur')).toBeVisible();
  expect(await page.evaluate(() => (window as typeof window & { __aiPrompts: string[] }).__aiPrompts)).toEqual(['Plan two days in Jaipur']);

  await page.getByRole('textbox', { name: 'Ask about your itinerary' }).fill('Give me a detailed plan');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('button', { name: 'Planning…' })).toBeVisible();
  await expect(page.getByText(/Day 50: Slow walk/)).toBeVisible();
  expect(await page.evaluate(() => (document.scrollingElement?.scrollHeight || 0) > window.innerHeight)).toBe(true);
  await page.getByRole('button', { name: 'Collapse reply' }).last().click();
  await expect(page.getByText(/Day 50: Slow walk/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Show full reply' }).click();
  await expect(page.getByText(/Day 50: Slow walk/)).toBeVisible();
  const conversation = page.getByRole('log', { name: 'AI itinerary conversation' });
  expect(await conversation.evaluate((element) => element.scrollHeight <= element.clientHeight)).toBe(true);
  const scrollBefore = await page.evaluate(() => document.scrollingElement?.scrollTop ?? 0);
  await page.mouse.wheel(0, 600);
  await expect.poll(() => page.evaluate(() => document.scrollingElement?.scrollTop ?? 0)).toBeGreaterThan(scrollBefore);

  await page.getByRole('button', { name: 'New chat' }).click();
  await expect(page.getByText('Suggested plan for Plan two days in Jaipur')).toHaveCount(0);
  await expect(page.getByText(/Day 50: Slow walk/)).toHaveCount(0);
  expect(await page.getByRole('textbox', { name: 'Ask about your itinerary' }).inputValue()).toBe('');

  await page.goto('/ai-chat-test');
  await page.getByRole('button', { name: 'Resume chat' }).click();
  await expect(page.getByText(/Day 50: Slow walk/)).toBeVisible();
  await page.getByRole('textbox', { name: 'Ask about your itinerary' }).fill('One more itinerary idea');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Suggested plan for One more itinerary idea')).toBeVisible();
  expect(await page.evaluate(() => (window as typeof window & { __aiHistory: { role: string }[] }).__aiHistory.map((item) => item.role))).toEqual(['assistant', 'assistant', 'user', 'assistant', 'user', 'assistant']);

  await page.getByRole('button', { name: 'New chat' }).click();
  await page.getByRole('textbox', { name: 'Ask about your itinerary' }).fill('Plan a quiet morning');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Suggested plan for Plan a quiet morning')).toBeVisible();
});
