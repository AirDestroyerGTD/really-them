// What to do after responding to a suspicious message. One object renders the page's
// "If you already replied" section and feeds the assistant's read, so both say the same.
// General first steps only: it tells people to contact their own bank or provider through
// a channel they find themselves, and never collects anything.

/**
 * The guide, one entry per thing a visitor may already have done.
 */
export const GUIDE = [
  {
    id: "clicked",
    title: "I tapped the link but typed nothing",
    steps: [
      "Close the page. Do not type anything into it.",
      "If a file downloaded or an app asked to install, do not open or install it, and delete it.",
      "Watch for follow-up calls or messages that mention the first one: they are part of the same scam.",
    ],
  },
  {
    id: "typed_password",
    title: "I typed a password or login details",
    steps: [
      "Change that password now, on the real website or app that you open yourself, not through the link.",
      "If you use the same password anywhere else, change it there too.",
      "Turn on two-step verification if the service offers it.",
      "Tell the organisation through a phone number or website you find yourself, so they can watch the account.",
    ],
  },
  {
    id: "shared_code",
    title: "I shared a one-time code",
    steps: [
      "Call the organisation now, on a number you find yourself, such as the one on your card or its official website. A code lets someone log in or approve a payment.",
      "Ask them to block new logins or payments and to check for anything you did not do.",
      "Change your password once they have secured the account.",
    ],
  },
  {
    id: "card_details",
    title: "I gave card details or paid a fee",
    steps: [
      "Call your bank or card issuer now, on the number on the back of your card, and ask them to block the card.",
      "Ask whether the payment can be stopped or disputed, and check your statement for other charges.",
      "Keep the message and any receipt: your bank may ask for them.",
    ],
  },
  {
    id: "sent_money",
    title: "I moved money or bought gift cards or crypto",
    steps: [
      "Call your bank at once, on a number you find yourself, and say it was a scam. The sooner they know, the better the chance to stop or recover a transfer.",
      "For gift cards, contact the company that issued them with the card numbers and receipts.",
      "Report it to your local police or national fraud reporting service.",
    ],
  },
  {
    id: "remote_access",
    title: "I installed an app that lets someone see or control my screen",
    steps: [
      "Disconnect the device from the internet and uninstall the app.",
      "From another device, change the passwords of your bank and email accounts.",
      "Call your bank on a number you find yourself, and ask them to check for payments you did not make.",
    ],
  },
  {
    id: "replied",
    title: "I replied or called the number back",
    steps: [
      "Do not answer further messages or calls from that number.",
      "If you gave any personal details, watch for messages that use them to sound more convincing.",
      "Block the number, and report the message to your phone carrier's spam service if it has one.",
    ],
  },
];

/**
 * Reads the guide.
 */
export class SafetyGuide {
  /**
   * The ids, for the action's enum.
   *
   * :return: The situation ids.
   */
  static ids() {
    return GUIDE.map(entry => entry.id);
  }

  /**
   * The guide, or the entries for some situations.
   *
   * :param ids: Situation ids, or an empty list for all.
   * :return: Copies of the entries, with a note that these are general first steps.
   */
  static read(ids = []) {
    const wanted = ids.length ? GUIDE.filter(entry => ids.includes(entry.id)) : GUIDE;
    return {
      situations: wanted.map(entry => ({ id: entry.id, title: entry.title, steps: [...entry.steps] })),
      note: "General first steps, not legal or financial advice. Always contact your bank or provider through a channel you find yourself.",
    };
  }
}
