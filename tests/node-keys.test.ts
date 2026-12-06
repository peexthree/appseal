import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  NODE_PACK_RUB,
  isNodeKind,
  nodeKeyLabel,
  nodePackOfKind,
  parseNodeMarker,
} from "../src/lib/node-keys.ts";
import { handleBotInput } from "../src/lib/telegram-bot.ts";

describe("node-keys helpers", () => {
  it("parses valid node markers and rejects invalid ones", () => {
    assert.deepEqual(parseNodeMarker("node5:123456:ru"), {
      pack: 5,
      chatId: "123456",
      lang: "ru",
    });
    assert.deepEqual(parseNodeMarker("node15:chat_abc-1:en"), {
      pack: 15,
      chatId: "chat_abc-1",
      lang: "en",
    });
    assert.equal(parseNodeMarker("node10:123456:ru"), null);
    assert.equal(parseNodeMarker("node5:ab:ru"), null);
    assert.equal(parseNodeMarker("other:123456:ru"), null);
    assert.equal(parseNodeMarker(""), null);
  });

  it("identifies node kinds, packs, labels, and RUB prices", () => {
    assert.equal(isNodeKind("node5"), true);
    assert.equal(isNodeKind("node15"), true);
    assert.equal(isNodeKind("pro"), false);
    assert.equal(nodePackOfKind("node5"), 5);
    assert.equal(nodePackOfKind("node15"), 15);
    assert.equal(nodeKeyLabel("12345"), "TG 12345");
    assert.equal(NODE_PACK_RUB[5], "490.00");
    assert.equal(NODE_PACK_RUB[15], "1490.00");
  });
});

describe("telegram bot node flow", () => {
  it("/nodekey and /node open the node section", () => {
    const s1 = handleBotInput({ stage: "idle" }, "/nodekey", "ru");
    assert.equal(s1.intent.action, "node_section");
    const s2 = handleBotInput({ stage: "idle" }, "/node", "en");
    assert.equal(s2.intent.action, "node_section");
  });

  it("/nodekeys triggers node_keys intent", () => {
    const step = handleBotInput({ stage: "idle" }, "/nodekeys", "ru");
    assert.equal(step.intent.action, "node_keys");
  });

  it("/nodebuy5 moves to await_email with mode=node and nodePack=5, then email triggers create_node_purchase", () => {
    const s1 = handleBotInput({ stage: "idle" }, "/nodebuy5", "ru");
    assert.equal(s1.state.stage, "await_email");
    assert.equal(s1.state.mode, "node");
    assert.equal(s1.state.nodePack, 5);
    assert.equal(s1.intent.action, "reply");

    const s2 = handleBotInput(s1.state, "user@example.com", "ru");
    assert.equal(s2.state.stage, "paid_pending");
    assert.equal(s2.intent.action, "create_node_purchase");
    if (s2.intent.action === "create_node_purchase") {
      assert.equal(s2.intent.nodePack, 5);
      assert.equal(s2.intent.email, "user@example.com");
    }
  });

  it("deep-link /start en-node_pack15 starts node pack 15 purchase", () => {
    const s1 = handleBotInput({ stage: "idle" }, "/start en-node_pack15", "en");
    assert.equal(s1.state.stage, "await_email");
    assert.equal(s1.state.mode, "node");
    assert.equal(s1.state.nodePack, 15);
  });
});
