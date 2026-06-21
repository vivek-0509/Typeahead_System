class Trie {
  constructor() {
    this.root = { children: new Map(), end: false };
  }

  insert(word) {
    let node = this.root;
    for (const ch of word) {
      let next = node.children.get(ch);
      if (!next) {
        next = { children: new Map(), end: false };
        node.children.set(ch, next);
      }
      node = next;
    }
    node.end = true;
  }

  wordsWithPrefix(prefix) {
    let node = this.root;
    for (const ch of prefix) {
      node = node.children.get(ch);
      if (!node) return [];
    }

    const out = [];
    const stack = [[node, prefix]];
    while (stack.length) {
      const [current, word] = stack.pop();
      if (current.end) out.push(word);
      for (const [ch, child] of current.children) {
        stack.push([child, word + ch]);
      }
    }
    return out;
  }
}

module.exports = Trie;
