declare global {
  interface Window {
    Hooses?: { icon: (nome: string, classes?: string) => string; iconNames: () => string[] };
  }
}
export {};
