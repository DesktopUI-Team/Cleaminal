export type TokenKind =
    | "command"
    | "argument"
    | "parameter"
    | "string"
    | "variable"
    | "number"
    | "operator";

export interface Token {
    start: number;
    end: number;
    kind: TokenKind;
}

const pieces = /("[^"]*"?|'[^']*'?)|(\$\{?[\w:]+\}?|%\w+%)|(&&|\|\||[|;&<>=(){}])|([^\s"'|;&<>=(){}$%]+)|(\s+)|(.)/g;
// After one of these the next word is a command again.
const startsCommand = ["|", "||", "&", "&&", ";", "(", "{"];

// Colours a typed line the way PowerShell does: command, parameters, strings and so on.
export function highlight(line: string, slashParameters: boolean): Token[] {
    const tokens: Token[] = [];
    let commandNext = true;

    for (const found of line.matchAll(pieces)) {
        const [text, quoted, variable, operator, word, space] = found;
        if (space) {
            continue;
        }
        let kind: TokenKind = "argument";
        if (quoted) {
            kind = "string";
        } else if (variable) {
            kind = "variable";
        } else if (operator) {
            kind = "operator";
        } else if (word) {
            if (commandNext) {
                kind = "command";
            } else if (word.startsWith("-") || (slashParameters && /^\/[a-z?]{1,2}(:.*)?$/i.test(word))) {
                kind = "parameter";
            } else if (/^\d+(\.\d+)?$/.test(word)) {
                kind = "number";
            }
        }
        commandNext = operator ? startsCommand.includes(operator) || commandNext : false;
        tokens.push({ start: found.index, end: found.index + text.length, kind });
    }
    return tokens;
}
