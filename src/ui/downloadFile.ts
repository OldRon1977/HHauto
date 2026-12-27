// downloadFile.ts -- hands the player a text as a file of the browser's downloads.

export function downloadFile(name: string, content: string, mimeType: string): void {
    const link = document.createElement("a");
    link.download = name;
    link.href = URL.createObjectURL(new Blob([content], { type: mimeType }));
    link.click();
}
