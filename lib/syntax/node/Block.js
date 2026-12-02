import {
    WhiteSpace,
    Comment,
    Semicolon,
    AtKeyword,
    Ident,
    Colon,
    LeftCurlyBracket,
    RightCurlyBracket
} from '../../tokenizer/index.js';
import { decode } from '../../utils/ident.js';
import { isCustomProperty } from '../../utils/names.js';

const AMPERSAND = 0x0026;       // U+0026 AMPERSAND (&)

function consumeRaw() {
    return this.Raw(null, true);
}
function consumeRule(keyframeList = false) {
    return this.parseWithFallback(keyframeList ? this.Rule.bind(this, false) : this.Rule, consumeRaw);
}
function consumeRawDeclaration() {
    return this.Raw(this.consumeUntilSemicolonIncluded, true);
}
function consumeDeclaration() {
    if (this.tokenType === Semicolon) {
        return consumeRawDeclaration.call(this, this.tokenIndex);
    }

    const node = this.parseWithFallback(this.Declaration, consumeRawDeclaration);

    if (this.tokenType === Semicolon) {
        this.next();
    }

    return node;
}

function startsNestedTypeRule() {
    if (this.tokenType !== Ident) {
        return false;
    }

    for (let cursor = this.tokenIndex + 1; cursor < this.tokenCount; cursor++) {
        const type = this.getTokenType(cursor);

        if (type === Semicolon || type === RightCurlyBracket) {
            return false;
        }

        if (type === LeftCurlyBracket) {
            if (this.lookupTypeNonSC(1) !== Colon) {
                return true;
            }

            // Custom properties can contain a block anywhere in the value.
            // Other properties can use a block as their entire value.
            const name = decode(this.substring(this.tokenStart, this.tokenEnd));
            return !isCustomProperty(name) && this.lookupTypeNonSC(2) !== LeftCurlyBracket;
        }

        if (this.isBlockOpenerTokenType(type)) {
            const end = this.getBlockTokenPairIndex(cursor);
            if (end === -1) {
                return false;
            }
            cursor = end;
        }
    }

    return false;
}

export const name = 'Block';
export const walkContext = 'block';
export const structure = {
    children: [[
        'Atrule',
        'Rule',
        'Declaration'
    ]]
};

export function parse(isStyleBlock, { allowNestedTypeRules = false, keyframeList = false } = {}) {
    const consumer = isStyleBlock ? consumeDeclaration : consumeRule;
    const start = this.tokenStart;
    let children = this.createList();

    this.eat(LeftCurlyBracket);

    scan:
    while (!this.eof) {
        switch (this.tokenType) {
            case RightCurlyBracket:
                break scan;

            case WhiteSpace:
            case Comment:
                this.next();
                break;

            case AtKeyword:
                children.push(this.parseWithFallback(this.Atrule.bind(this, isStyleBlock), consumeRaw));
                break;

            default:
                if (isStyleBlock && (this.isDelim(AMPERSAND) ||
                    (allowNestedTypeRules && startsNestedTypeRule.call(this)))) {
                    children.push(consumeRule.call(this));
                } else {
                    children.push(consumer.call(this, keyframeList));
                }
        }
    }

    if (!this.eof) {
        this.eat(RightCurlyBracket);
    }

    return {
        type: 'Block',
        loc: this.getLocation(start, this.tokenStart),
        children
    };
}

export function generate(node) {
    this.token(LeftCurlyBracket, '{');
    this.children(node, prev => {
        if (prev.type === 'Declaration') {
            this.token(Semicolon, ';');
        }
    });
    this.token(RightCurlyBracket, '}');
}
