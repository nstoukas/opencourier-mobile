import { spawnSync } from 'child_process';
import { readFileSync } from 'fs';
import path from 'path';
import ts from 'typescript';
import type { ChatMessage } from '@app/services/chat/chatService';
import type { OutgoingChat } from '@app/services/chat/chatOutgoing';
import { chatRows } from './chatRows';

// Spec 0092 (AC-8, AC-9): messages, unsent ones and day lines in one list.
const message = (
  id: string,
  createdAt: string,
  over: Partial<ChatMessage> = {},
): ChatMessage => ({
  id,
  senderKind: 'DISPATCH',
  senderName: 'Dispatch',
  body: id,
  deliveryId: null,
  orderReference: null,
  createdAt,
  ...over,
});

const unsent = (id: string): OutgoingChat => ({
  clientMessageId: id,
  body: id,
  deliveryId: null,
  state: 'sending',
});

const NOW = Date.parse('2026-11-20T10:00:00Z');
const keys = (rows: ReturnType<typeof chatRows>) => rows.map(row => row.key);

describe('chatRows', () => {
  it('is empty with nothing to show: no day line on its own', () => {
    expect(chatRows([], [], NOW)).toEqual([]);
  });

  it('puts one line before the messages of each day', () => {
    expect(
      keys(
        chatRows(
          [
            message('a', '2026-11-18T08:00:00Z'),
            message('b', '2026-11-18T09:00:00Z'),
            message('c', '2026-11-20T08:00:00Z'),
          ],
          [],
          NOW,
        ),
      ),
    ).toEqual(['day-2026-11-18', 'a', 'b', 'day-2026-11-20', 'c']);
  });

  // 22:30 in UTC on the 18th is 00:30 on the 19th in Greece.
  it("a message near midnight stands under the co-op's day", () => {
    expect(
      keys(
        chatRows(
          [
            message('before', '2026-11-18T21:59:00Z'),
            message('after', '2026-11-18T22:30:00Z'),
          ],
          [],
          NOW,
        ),
      ),
    ).toEqual(['day-2026-11-18', 'before', 'day-2026-11-19', 'after']);
  });

  // Setting process.env.TZ inside a Jest test does not change the zone, so the real sources run in a child Node
  // process started in each zone.
  describe('whatever the zone of the phone', () => {
    const compiled = (file: string) =>
      ts.transpileModule(readFileSync(path.join(__dirname, file), 'utf8'), {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2019,
          esModuleInterop: true,
        },
      }).outputText;

    it.each(['America/Adak', 'Pacific/Kiritimati', 'UTC'])('%s', zone => {
      const script = `
        const load = (source, require) => {
          const module = { exports: {} };
          new Function('require', 'module', 'exports', source)(require, module, module.exports);
          return module.exports;
        };
        // coopDate needs neither moment nor the translations.
        const time = load(${JSON.stringify(
          compiled('timeWorked.ts'),
        )}, () => ({}));
        const { chatRows } = load(${JSON.stringify(
          compiled('chatRows.ts'),
        )}, () => time);
        const at = createdAt => ({ id: createdAt, createdAt });
        process.stdout.write(JSON.stringify(
          chatRows([at('2026-11-18T21:59:00Z'), at('2026-11-18T22:30:00Z')], [], 0)
            .filter(row => row.kind === 'day')
            .map(row => row.date),
        ));
      `;
      const run = spawnSync(process.execPath, ['-e', script], {
        env: { ...process.env, TZ: zone },
        encoding: 'utf8',
      });
      expect(run.stderr).toBe('');
      expect(JSON.parse(run.stdout)).toEqual(['2026-11-18', '2026-11-19']);
    });
  });

  it('puts the unsent ones last, under today, with no second line for the same day', () => {
    const stored = message('a', '2026-11-20T08:00:00Z');
    expect(keys(chatRows([stored], [unsent('x'), unsent('y')], NOW))).toEqual([
      'day-2026-11-20',
      'a',
      'x',
      'y',
    ]);
  });

  it('starts a new day for unsent words after older messages', () => {
    expect(
      keys(
        chatRows([message('a', '2026-11-18T08:00:00Z')], [unsent('x')], NOW),
      ),
    ).toEqual(['day-2026-11-18', 'a', 'day-2026-11-20', 'x']);
  });

  // 00:01 on the 19th in Greece by the server, while the phone still says 23:59 on the 18th.
  it.each([
    ['only that message', []],
    ['the day before too', [message('a', '2026-11-18T12:00:00Z')]],
  ])(
    'a phone a little behind across midnight adds no earlier day line, with %s',
    (_name, earlier) => {
      const rows = chatRows(
        [...earlier, message('b', '2026-11-18T22:01:00Z')],
        [unsent('x')],
        Date.parse('2026-11-18T21:59:00Z'),
      );
      expect(keys(rows).slice(-3)).toEqual(['day-2026-11-19', 'b', 'x']);
      expect(rows.filter(row => row.kind === 'day')).toHaveLength(
        earlier.length + 1,
      );
      expect(new Set(keys(rows)).size).toBe(rows.length);
    },
  );

  it('never shows the same message twice: the stored one wins', () => {
    const rows = chatRows(
      [message('a', '2026-11-18T08:00:00Z', { clientMessageId: 'x' })],
      [unsent('x')],
      NOW,
    );
    // And no line for today, which holds nothing else.
    expect(keys(rows)).toEqual(['day-2026-11-18', 'a']);
  });
});
