// What Cleaminal was asked to open: a folder from "Open in Cleaminal", and from
// replacement mode also the shell that was about to be used.
export interface Asked {
    takeover: boolean;
    shell?: string;
    folder?: string;
}

export function parseArguments(args: string[]): Asked {
    const asked: Asked = { takeover: false };
    for (let i = 0; i < args.length; i++) {
        if (args[i] === "--takeover") {
            asked.takeover = true;
        } else if (args[i] === "--shell") {
            asked.shell = args[++i];
        } else {
            asked.folder = args[i];
        }
    }
    return asked;
}
