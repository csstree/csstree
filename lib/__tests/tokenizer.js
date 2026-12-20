import assert from 'assert';
import { TokenStream, tokenize, tokenNames } from 'css-tree';
import * as fixture from './fixture/tokenize.js';

describe('tokenize/stream', () => {
    const createStream = source => new TokenStream(source, tokenize);
    const css = '.test\n{\n  prop: url(foo/bar.jpg) url( a\\(\\33 \\).\\ \\"\\\'test ) calc(1 + 1) \\x \\aa ;\n}<!--<-->\\\n';
    const tokens = [
        { type: 'delim-token', chunk: '.', balance: 31 },
        { type: 'ident-token', chunk: 'test', balance: 31 },
        { type: 'whitespace-token', chunk: '\n', balance: 31 },
        { type: '{-token', chunk: '{', balance: 25 },
        { type: 'whitespace-token', chunk: '\n  ', balance: 25 },
        { type: 'ident-token', chunk: 'prop', balance: 25 },
        { type: 'colon-token', chunk: ':', balance: 25 },
        { type: 'whitespace-token', chunk: ' ', balance: 25 },
        { type: 'url-token', chunk: 'url(foo/bar.jpg)', balance: 25 },
        { type: 'whitespace-token', chunk: ' ', balance: 25 },
        { type: 'url-token', chunk: 'url( a\\(\\33 \\).\\ \\"\\\'test )', balance: 25 },
        { type: 'whitespace-token', chunk: ' ', balance: 25 },
        { type: 'function-token', chunk: 'calc(', balance: 18 },
        { type: 'number-token', chunk: '1', balance: 18 },
        { type: 'whitespace-token', chunk: ' ', balance: 18 },
        { type: 'delim-token', chunk: '+', balance: 18 },
        { type: 'whitespace-token', chunk: ' ', balance: 18 },
        { type: 'number-token', chunk: '1', balance: 18 },
        { type: ')-token', chunk: ')', balance: 12 },
        { type: 'whitespace-token', chunk: ' ', balance: 25 },
        { type: 'ident-token', chunk: '\\x', balance: 25 },
        { type: 'whitespace-token', chunk: ' ', balance: 25 },
        { type: 'ident-token', chunk: '\\aa ', balance: 25 },
        { type: 'semicolon-token', chunk: ';', balance: 25 },
        { type: 'whitespace-token', chunk: '\n', balance: 25 },
        { type: '}-token', chunk: '}', balance: 3 },
        { type: 'CDO-token', chunk: '<!--', balance: 31 },
        { type: 'delim-token', chunk: '<', balance: 31 },
        { type: 'CDC-token', chunk: '-->', balance: 31 },
        { type: 'delim-token', chunk: '\\', balance: 31 },
        { type: 'whitespace-token', chunk: '\n', balance: 31 }
    ];
    const dump = tokens.map(({ type, chunk, balance }, idx) => ({
        idx,
        type,
        chunk,
        balance
    }));
    const types = tokens.map(token => token.type);
    const start = tokens.map(function(token) {
        const start = this.offset;
        this.offset += token.chunk.length;
        return start;
    }, { offset: 0 });
    const end = tokens.map(function(token) {
        this.offset += token.chunk.length;
        return this.offset;
    }, { offset: 0 });

    it('edge case: no arguments', () => {
        const stream = createStream();

        assert.strictEqual(stream.eof, true);
        assert.strictEqual(stream.tokenType, 0);
        assert.strictEqual(stream.source, '');
    });

    it('edge case: empty input', () => {
        const stream = createStream('');

        assert.strictEqual(stream.eof, true);
        assert.strictEqual(stream.tokenType, 0);
        assert.strictEqual(stream.source, '');
    });

    it('should convert input to string', () => {
        const stream = createStream({
            toString() {
                return css;
            }
        });

        assert.strictEqual(stream.source, css);
    });

    it('should accept a Buffer', () => {
        const stream = createStream(Buffer.from(css));

        assert.strictEqual(stream.source, css);
    });

    it('dump()', () => {
        const stream = createStream(css);

        assert.deepStrictEqual(stream.dump(), dump);
    });

    it('next() types', () => {
        const stream = createStream(css);
        const actual = [];

        while (!stream.eof) {
            actual.push(tokenNames[stream.tokenType]);
            stream.next();
        }

        assert.deepStrictEqual(actual, types);
    });

    it('next() start', () => {
        const stream = createStream(css);
        const actual = [];

        while (!stream.eof) {
            actual.push(stream.tokenStart);
            stream.next();
        }

        assert.deepStrictEqual(actual, start);
    });

    it('next() end', () => {
        const stream = createStream(css);
        const actual = [];

        while (!stream.eof) {
            actual.push(stream.tokenEnd);
            stream.next();
        }

        assert.deepStrictEqual(actual, end);
    });

    it('skip()', () => {
        const stream = createStream(css);
        const targetTokens = tokens.filter(token =>
            token.type === 'ident-token' || token.type === 'delim-token'
        );
        const actual = targetTokens
            .map(function(token, idx, idents) {
                return idx ? tokens.indexOf(token) - tokens.indexOf(idents[idx - 1]) : tokens.indexOf(token);
            })
            .map(function(skip) {
                stream.skip(skip);
                return tokenNames[stream.tokenType];
            });

        assert.strictEqual(actual.length, 8); // 4 x Indentifier + 4 x delim-token
        assert.deepStrictEqual(actual, targetTokens.map(token => token.type));
    });

    it('skip() to end', () => {
        const stream = createStream(css);

        stream.skip(tokens.length);

        assert.strictEqual(stream.eof, true);
    });

    describe('getBlockTokenPairIndex()', () => {
        it('all blocks closed', () => {
            const stream = createStream('start fn({[()]}) end');
            const actual = [];

            stream.forEachToken((type, start, end, index) => {
                actual.push(stream.getBlockTokenPairIndex(index));
            });

            assert.deepStrictEqual(actual, [-1, -1, 9, 8, 7, 6, 5, 4, 3, 2, -1, -1]);
        });

        it('non-closed blocks', () => {
            const stream = createStream('start fn(]}()[{)');
            const actual = [];

            stream.forEachToken((type, start, end, index) => {
                actual.push(stream.getBlockTokenPairIndex(index));
            });

            assert.deepStrictEqual(actual, [-1, -1, -1, -1, -1, 6, 5, -1, -1, -1]);
        });
    });

    describe('Raw', () => {
        const LEFTCURLYBRACKET = 0x007B; // U+007B LEFT CURLY BRACKET ({)
        const SEMICOLON = 0x003B;        // U+003B SEMICOLON (;)
        const leftCurlyBracket = code => code === LEFTCURLYBRACKET ? 1 : 0;
        const semicolonIncluded = code => code === SEMICOLON ? 2 : 0;
        /* eslint-disable key-spacing */
        const tests = [
            {
                source: '? { }',
                start:  '^',
                skip:   '^',
                mode: leftCurlyBracket,
                expected: '? '
            },
            {
                // issues #56
                source: 'div { }',
                start:  '^',
                skip:   '^',
                mode: leftCurlyBracket,
                expected: 'div '
            },
            {
                source: 'foo(bar(1)(2)(3[{}])(4{}){}(5))',
                start:  '             ^',
                skip:   '             ^',
                mode: leftCurlyBracket,
                expected: '(3[{}])(4{})'
            },
            {
                source: 'foo(bar(1) (2) (3[{}]) (4{}) {} (5))',
                start:  '               ^',
                skip:   '                ^',
                mode: leftCurlyBracket,
                expected: '(3[{}]) (4{}) '
            },
            {
                source: 'func(a func(;))',
                start:  '     ^',
                skip:   '       ^',
                mode: semicolonIncluded,
                expected: 'a func(;)'
            },
            {
                source: 'func(a func(;))',
                start:  '     ^',
                skip:   '            ^',
                mode: semicolonIncluded,
                expected: 'a func(;)'
            },
            {
                source: 'func(a func(;); b)',
                start:  '     ^',
                skip:   '       ^',
                mode: semicolonIncluded,
                expected: 'a func(;);'
            },
            {
                source: 'func()',
                start:  '     ^',
                skip:   '     ^',
                mode: null,
                expected: ''
            },
            {
                source: 'func([{}])',
                start:  '      ^',
                skip:   '       ^',
                mode: null,
                expected: '{}'
            },
            {
                source: 'func([{})',
                start:  '     ^',
                skip:   '      ^',
                mode: null,
                expected: '[{})'
            },
            {
                source: 'func(1, 2, 3) {}',
                start:  '^',
                skip:   '      ^',
                mode: null,
                expected: 'func(1, 2, 3) {}'
            }
        ];
        /* eslint-enable key-spacing */

        tests.forEach(function(test, idx) {
            it('testcase#' + idx, () => {
                const stream = createStream(test.source, tokenize);
                const startOffset = test.start.indexOf('^');
                const skipToOffset = test.skip.indexOf('^');
                let startToken = stream.tokenIndex;

                while (stream.tokenStart < startOffset) {
                    stream.next();
                    startToken = stream.tokenIndex;
                }

                while (stream.tokenStart < skipToOffset) {
                    stream.next();
                }

                stream.skipUntilBalanced(startToken, test.mode || (() => 0));
                assert.strictEqual(
                    stream.source.substring(startOffset, stream.tokenStart),
                    test.expected
                );
            });
        });
    });

    it('dynamic buffer', () => {
        const bufferSize = createStream(css, tokenize).offsetAndType.length + 10;
        const stream = createStream('.'.repeat(bufferSize), tokenize);
        let count = 0;

        while (!stream.eof) {
            count++;
            stream.next();
        }

        assert.strictEqual(count, bufferSize);
        assert(stream.offsetAndType.length >= bufferSize);
    });

    describe('values', () => {
        ['valid', 'invalid'].forEach(testType => {
            fixture.forEachTest(testType, (name, value, expected) => {
                it(name, () => {
                    const actual = [];

                    tokenize(value, (type, start, end) => actual.push({
                        type: tokenNames[type],
                        chunk: value.substring(start, end)
                    }));

                    assert[testType === 'valid' ? 'deepEqual' : 'notDeepEqual'](
                        actual,
                        expected
                    );
                });
            });
        });
    });

    describe('bad-string-token (issue #226)', () => {
        const lineEndings = [
            ['LF', '\n'],
            ['CR', '\r'],
            ['FF', '\f'],
            ['CRLF', '\r\n']
        ];

        for (const quote of ['"', "'"]) {
            for (const [label, newline] of lineEndings) {
                it(`leaves ${label} for the next token (${quote})`, () => {
                    const source = `${quote}fo${newline}o${quote}`;
                    const actual = [];

                    tokenize(source, (type, start, end) => actual.push({
                        type: tokenNames[type],
                        start,
                        end,
                        chunk: source.slice(start, end)
                    }));

                    assert.deepStrictEqual(actual, [
                        { type: 'bad-string-token', start: 0, end: 3, chunk: `${quote}fo` },
                        { type: 'whitespace-token', start: 3, end: 3 + newline.length, chunk: newline },
                        { type: 'ident-token', start: 3 + newline.length, end: 4 + newline.length, chunk: 'o' },
                        { type: 'string-token', start: 4 + newline.length, end: 5 + newline.length, chunk: quote }
                    ]);
                });
            }
        }

        it('merges trailing horizontal whitespace after the newline into the whitespace token', () => {
            const source = '"fo\r\n \to"';
            const actual = [];

            tokenize(source, (type, start, end) => actual.push({
                type: tokenNames[type],
                chunk: source.slice(start, end)
            }));

            assert.deepStrictEqual(actual, [
                { type: 'bad-string-token', chunk: '"fo' },
                { type: 'whitespace-token', chunk: '\r\n \t' },
                { type: 'ident-token', chunk: 'o' },
                { type: 'string-token', chunk: '"' }
            ]);
        });
    });
});
