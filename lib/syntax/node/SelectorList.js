import { Comma } from '../../tokenizer/index.js';

const COMMA = 0x002C; // U+002C COMMA (,)

function consumeUntilComma(code) {
    return code === COMMA ? 1 : 0;
}

function consumeRaw() {
    return this.Raw(consumeUntilComma, true);
}

function consumeForgivingSelector() {
    const startToken = this.tokenIndex;
    const selector = this.Selector();

    if (!this.eof &&
        this.tokenType !== Comma &&
        !this.isBalanceEdge(startToken)) {
        this.error();
    }

    return selector;
}

export const name = 'SelectorList';
export const walkContext = 'selector';
export const structure = {
    children: [[
        'Selector',
        'Raw'
    ]]
};

export function parse(forgiving = false) {
    const children = this.createList();

    while (!this.eof) {
        if (forgiving) {
            this.skipSC();
            children.push(this.parseWithFallback(consumeForgivingSelector, consumeRaw));
        } else {
            children.push(this.Selector());
        }

        if (this.tokenType === Comma) {
            this.next();
            continue;
        }

        break;
    }

    return {
        type: 'SelectorList',
        loc: this.getLocationFromList(children),
        children
    };
}

export function generate(node) {
    this.children(node, () => this.token(Comma, ','));
}
