from __future__ import annotations

import argparse
import sys
from pathlib import Path

# Allow running directly as `python src_zalan/cli_zalan.py`
sys.path.insert(0, str(Path(__file__).resolve().parent))

from agent_zalan import (  # noqa: E402
    EU_NOVA_LITE_MODEL_ID,
    create_book_assistant,
)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Interactive terminal chat for the Book Library AI assistant."
    )
    parser.add_argument(
        "--once",
        type=str,
        help="Send a single message, print the reply, and exit.",
    )
    args = parser.parse_args()

    agent = create_book_assistant()

    if args.once:
        response = agent(args.once)
        print(response)
        return 0

    print(f"Book Library Assistant ready ({EU_NOVA_LITE_MODEL_ID}).")
    print("Type 'exit' or 'quit' to leave.\n")

    while True:
        try:
            user_input = input("You: ").strip()
        except (EOFError, KeyboardInterrupt):
            print("\nGoodbye!")
            return 0

        if not user_input:
            continue
        if user_input.lower() in {"exit", "quit"}:
            print("Goodbye!")
            return 0

        response = agent(user_input)
        print(f"\nAssistant: {response}\n")


if __name__ == "__main__":
    raise SystemExit(main())
