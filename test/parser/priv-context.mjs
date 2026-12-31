import assert from 'node:assert/strict';
import { hljs } from '../../build/esm/all.js';

export default function() {
  it('shares context within one parse tree and isolates top-level parses', () => {
    const instance = hljs.newInstance();
    const beginMatches = [];
    const endMatches = [];
    const childMatches = [];

    instance.registerLanguage('context-parent', () => ({
      contains: [{
        begin: /\[/,
        end: /\]/,
        excludeBegin: true,
        excludeEnd: true,
        subLanguage: 'context-child',
        'on:begin': match => beginMatches.push(match),
        'on:end': match => endMatches.push(match)
      }]
    }));
    instance.registerLanguage('context-child', () => ({
      contains: [{
        match: /word/,
        'on:begin': match => childMatches.push(match)
      }]
    }));

    for (let parse = 0; parse < 2; parse++) {
      instance.highlight('[word]', { language: 'context-parent' });
    }

    assert.equal(beginMatches.length, 2);
    assert.equal(endMatches.length, 2);
    assert.equal(childMatches.length, 2);
    for (let parse = 0; parse < 2; parse++) {
      const begin = beginMatches[parse];
      const end = endMatches[parse];
      const context = begin._priv_context;

      assert.notStrictEqual(begin, end);
      assert.ok(context && typeof context === 'object');
      assert.strictEqual(end._priv_context, context);
      assert.strictEqual(childMatches[parse]._priv_context, context);
    }
    assert.notStrictEqual(beginMatches[0]._priv_context, beginMatches[1]._priv_context);
    assert.equal('_priv_context' in instance, false);
  });

  describe('subLanguage as a function of the context', () => {
    const newInstance = () => {
      const instance = hljs.newInstance();
      // `@name` records a language, and `[...]` uses it
      instance.registerLanguage('context-parent', () => ({
        contains: [
          {
            match: /@[\w-]+/,
            'on:begin': match => { match._priv_context.name = match[0].slice(1); }
          },
          {
            begin: /\[/,
            end: /\]/,
            excludeBegin: true,
            excludeEnd: true,
            subLanguage: context => context.name
          }
        ]
      }));
      instance.registerLanguage('context-child', () => ({ aliases: ['child'] }));
      return instance;
    };
    const render = (instance, code) =>
      instance.highlight(code, { language: 'context-parent' }).value;

    it('accepts a name or an alias', () => {
      const instance = newInstance();
      for (const name of ['context-child', 'child', 'Child']) {
        assert.equal(
          render(instance, `@${name} [x]`),
          `@${name} [<span class="language-context-child">x</span>]`
        );
      }
    });

    it('can pick a different language for each match', () => {
      const instance = newInstance();
      instance.registerLanguage('context-other', () => ({}));
      assert.equal(
        render(instance, '@child [x] @context-other [y]'),
        '@child [<span class="language-context-child">x</span>]'
        + ' @context-other [<span class="language-context-other">y</span>]'
      );
    });

    it('leaves the text plain without a registered language', () => {
      const instance = newInstance();
      // `python` is a known grammar that this instance has not registered
      for (const code of ['[x]', '@unknown [x]', '@python [x]', '@constructor [x]', '@__proto__ [x]']) {
        assert.equal(render(instance, code), code);
      }
    });

    it('does not keep a choice for the next parse', () => {
      const instance = newInstance();
      assert.match(render(instance, '@child [x]'), /language-context-child/);
      assert.equal(render(instance, '[x]'), '[x]');
    });

    it('prefers a registered name to a built-in alias', () => {
      const instance = newInstance();
      // `sh` is a built-in alias of bash
      instance.registerLanguage('sh', () => ({}));
      assert.equal(render(instance, '@sh [x]'), '@sh [<span class="language-sh">x</span>]');
    });
  });
}
