import assert from 'node:assert/strict';
import { hljs } from '../../build/esm/all.js';

export default function() {
  const newInstance = (...modes) => {
    const instance = hljs.newInstance();
    instance.registerLanguage('child', () => ({ aliases: ['kid'] }));
    instance.registerLanguage('other', () => ({}));
    instance.registerLanguage('parent', () => ({ contains: modes }));
    return instance;
  };
  const render = (instance, code) =>
    instance.highlight(code, { language: 'parent' }).value;

  // The compiler changes the modes that it gets, so each test makes new ones.
  // `<name:text>` names its own language
  const named = () => ({
    begin: /<([\w-]*):/,
    end: />/,
    excludeBegin: true,
    excludeEnd: true,
    subLanguage: match => match[1]
  });
  // `@name` records a language in the context, for a later rule
  const record = () => ({
    match: /@(\w+)/,
    'on:begin': match => { match._priv_context.name = match[0].slice(1); }
  });

  it('picks the language from the match, by name or alias', () => {
    const instance = newInstance(named());
    for (const name of ['child', 'kid', 'Kid']) {
      assert.equal(
        render(instance, `<${name}:x>`),
        `&lt;${name}:<span class="language-child">x</span>&gt;`
      );
    }
  });

  it('picks again for each match, and does not change the compiled mode', () => {
    const mode = named();
    const pick = mode.subLanguage;
    const instance = newInstance(mode);
    assert.equal(
      render(instance, '<child:x> <other:y> <:z>'),
      '&lt;child:<span class="language-child">x</span>&gt;'
      + ' &lt;other:<span class="language-other">y</span>&gt;'
      + ' &lt;:z&gt;'
    );
    assert.equal(instance.getLanguage('parent').contains[0].subLanguage, pick);
  });

  it('can read the context from an earlier rule', () => {
    const instance = newInstance(record(), {
      begin: /\[/,
      end: /\]/,
      excludeBegin: true,
      excludeEnd: true,
      subLanguage: match => match._priv_context.name
    });
    assert.equal(
      render(instance, '@child [x] @other [y]'),
      '@child [<span class="language-child">x</span>]'
      + ' @other [<span class="language-other">y</span>]'
    );
    // the next parse starts without a name
    assert.equal(render(instance, '[x]'), '[x]');
  });

  it('works in a mode that `starts` opens', () => {
    const instance = newInstance({
      begin: /\(/,
      end: /\)/,
      contains: [record()],
      starts: {
        end: /;/,
        excludeEnd: true,
        subLanguage: match => match._priv_context.name
      }
    });
    assert.equal(
      render(instance, '(@child)x;'),
      '(@child)<span class="language-child">x</span>;'
    );
  });

  it('runs once, so a later callback cannot change the choice', () => {
    let calls = 0;
    const instance = newInstance({
      begin: /\[(\w+):/,
      end: /\]/,
      excludeBegin: true,
      excludeEnd: true,
      contains: [record()],
      'on:begin': match => { match._priv_context.name = match[1]; },
      'on:end': match => { match._priv_context.name = null; },
      subLanguage: match => {
        calls++;
        return match._priv_context.name;
      }
    });
    assert.equal(
      render(instance, '[child:x @other y]'),
      '[child:<span class="language-child">x </span>@other<span class="language-child"> y</span>]'
    );
    assert.equal(calls, 1);
  });

  it('leaves the text plain without a registered language', () => {
    const instance = newInstance({ ...named(), keywords: 'x' });
    // `python` is a known grammar that this instance has not registered
    for (const name of ['', 'unknown', 'python', 'constructor', '__proto__']) {
      assert.equal(render(instance, `<${name}:x>`), `&lt;${name}:x&gt;`);
    }
  });

  it('leaves the text plain at the root of a grammar, which has no match', () => {
    const instance = newInstance();
    instance.registerLanguage('root', () => ({ subLanguage: () => 'child' }));
    assert.equal(instance.highlight('x', { language: 'root' }).value, 'x');
  });

  it('prefers a registered name to a built-in alias', () => {
    const instance = newInstance(named());
    // `sh` is a built-in alias of bash
    instance.registerLanguage('sh', () => ({}));
    assert.equal(render(instance, '<sh:x>'), '&lt;sh:<span class="language-sh">x</span>&gt;');
  });
}
