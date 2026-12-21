import assert, { strictEqual } from 'assert';
import { parse, generate, toPlainObject } from 'css-tree';
import { forEachTest as forEachAstTest } from './fixture/ast.js';
import { fixture as generateAutoWsFixture } from './fixture/generate-auto-emit-ws.js';

function createGenerateTests(name, test) {
    (test.skip ? it.skip : it)(name, () => {
        const ast = parse(test.source, test.options);
        const actual = generate(ast);
        const expected = 'generate' in test ? test.generate : test.source;

        // strings should be equal
        assert.strictEqual(actual, expected);
    });

    (test.skip ? it.skip : it)(name + ' (plain object)', () => {
        const ast = parse(test.source, test.options);
        const actual = generate(toPlainObject(ast));
        const expected = 'generate' in test ? test.generate : test.source;

        // strings should be equal
        assert.strictEqual(actual, expected);
    });

    (test.skip || test.skipRoundtrip ? it.skip : it)(name + ' (round-trip)', () => {
        const expected = parse(test.source, test.options);
        const actual = parse(generate(expected), test.options);

        // https://drafts.csswg.org/css-syntax/#serialization
        // The only requirement for serialization is that it must "round-trip" with parsing,
        // that is, parsing the stylesheet must produce the same data structures as parsing,
        // serializing, and parsing again, except for consecutive <whitespace-token>s,
        // which may be collapsed into a single token.
        assert.deepStrictEqual(actual, expected);
    });
}

function createGenerateWithSourceMapTest(name, test) {
    (test.skip ? it.skip : it)(name, () => {
        const ast = parse(test.source, {
            ...test.options,
            positions: true
        });

        // strings should be equal
        assert.strictEqual(
            generate(ast, { sourceMap: true }).css,
            'generate' in test ? test.generate : test.source
        );
    });
}

describe('generate', () => {
    forEachAstTest(createGenerateTests);

    it('should throws on unknown node type', () =>
        assert.throws(
            () => generate({ type: 'xxx' }),
            /Unknown node type/
        )
    );

    describe('sourceMap', () => {
        forEachAstTest(createGenerateWithSourceMapTest);

        it('should generate a map', () => {
            const ast = parse('.a {\n  color: red;\n}\n', {
                filename: 'test.css',
                positions: true
            });
            const result = generate(ast, { sourceMap: true });

            assert.strictEqual(result.css, '.a{color:red}');
            assert.strictEqual(result.map.toString(), '{"version":3,"sources":["test.css"],"names":[],"mappings":"AAAA,E,CACE,S"}');
        });

        it('complex CSS', () => {
            const ast = parse('.a { color: #ff0000; } .b { display: block; float: left; } @media foo { .c { color: red } }', {
                filename: 'test.css',
                positions: true
            });
            const result = generate(ast, { sourceMap: true });

            assert.strictEqual(result.css, '.a{color:#ff0000}.b{display:block;float:left}@media foo{.c{color:red}}');
            assert.strictEqual(result.map.toString(), '{"version":3,"sources":["test.css"],"names":[],"mappings":"AAAA,E,CAAK,a,CAAkB,E,CAAK,a,CAAgB,U,CAAe,WAAa,E,CAAK,W"}');
        });
    });

    describe('spec mode', () => {
        for (const fixture of generateAutoWsFixture) {
            const {
                id,
                ws,
                left: { value: leftValue },
                right: { value: rightValue }
            } = fixture;
            const expectedNoWs = `${leftValue}${rightValue}`;
            const expectedWs = `${leftValue} ${rightValue}`;

            it(id, () => {
                const actual = generate({
                    type: 'Value',
                    children: [
                        { type: 'Raw', value: leftValue },
                        { type: 'Raw', value: rightValue }
                    ]
                }, { mode: 'spec' });

                if (ws) {
                    strictEqual(actual, expectedWs);
                } else {
                    if (actual !== expectedNoWs) {
                        strictEqual(actual, expectedWs);
                    }
                }
            });
        }
    });

    describe('auto-emit whitespace', () => {
        it('should auto insert whitespaces where necessary', () => {
            const ast = parse('span#foo { border: 1%var(--a)#ff0000; }');

            assert.strictEqual(generate(ast), 'span#foo{border:1% var(--a) #ff0000}');
        });

        it('should not insert whitespaces for values passed to tokenize() by default', () => {
            const ast = parse('span#foo { border: 1%var(--a)#ff0000; }', {
                parseRulePrelude: false,
                parseValue: false
            });

            assert.strictEqual(generate(ast), 'span#foo{border:1%var(--a)#ff0000}');
        });
    });

    describe('bad-string-token serialization (issue #226)', () => {
        const lineEndings = [
            ['LF', '\n'],
            ['CR', '\r'],
            ['FF', '\f'],
            ['CRLF', '\r\n']
        ];

        for (const [label, newline] of lineEndings) {
            it(`preserves terminating ${label} and round-trips without swallowing following rules`, () => {
                const source = `.first{color:red"${newline}}.second{color:red}`;
                const ast = parse(source);
                const generated = generate(ast);

                assert.strictEqual(ast.children.first.block.children.first.value.type, 'Raw');
                assert.strictEqual(ast.children.first.block.children.first.value.value, `red"${newline}`);
                assert.strictEqual(generated, source);
                assert.deepStrictEqual(parse(generated), ast);
            });

            it(`preserves terminating ${label} while trimming trailing spaces`, () => {
                const source = `.first{color:red"${newline}  }.second{color:red}`;
                const expected = `.first{color:red"${newline}}.second{color:red}`;
                const ast = parse(source);
                const generated = generate(ast);

                assert.strictEqual(ast.children.first.block.children.first.value.value, `red"${newline}`);
                assert.strictEqual(generated, expected);
                assert.deepStrictEqual(parse(generated), ast);
            });
        }

        it('does not duplicate newline when bad-string-token is followed by more tokens in Raw', () => {
            const source = '.first{color:red"\nfoo}.second{color:red}';
            const ast = parse(source);
            const generated = generate(ast);

            assert.strictEqual(ast.children.first.block.children.first.value.value, 'red"\nfoo');
            assert.strictEqual(generated, source);
            assert.deepStrictEqual(parse(generated), ast);
        });
    });
});
