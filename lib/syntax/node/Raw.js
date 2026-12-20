import { BadString, WhiteSpace, getNewlineLength } from '../../tokenizer/index.js';

function getOffsetExcludeWS(startOffset) {
    if (this.tokenIndex > 0) {
        if (this.lookupType(-1) === WhiteSpace) {
            const wsStart = this.getTokenStart(this.tokenIndex - 1);

            if (this.tokenIndex > 1 && wsStart > startOffset && this.lookupType(-2) === BadString) {
                return wsStart + getNewlineLength(this.source, wsStart, this.charCodeAt(wsStart));
            }

            return this.tokenIndex > 1
                ? wsStart
                : this.firstCharOffset;
        }
    }

    return this.tokenStart;
}

export const name = 'Raw';
export const structure = {
    value: String
};

export function parse(consumeUntil, excludeWhiteSpace) {
    const startOffset = this.getTokenStart(this.tokenIndex);
    let endOffset;

    this.skipUntilBalanced(this.tokenIndex, consumeUntil || this.consumeUntilBalanceEnd);

    if (excludeWhiteSpace && this.tokenStart > startOffset) {
        endOffset = getOffsetExcludeWS.call(this, startOffset);
    } else {
        endOffset = this.tokenStart;
    }

    return {
        type: 'Raw',
        loc: this.getLocation(startOffset, endOffset),
        value: this.substring(startOffset, endOffset)
    };
}

export function generate(node) {
    this.tokenize(node.value);
}
