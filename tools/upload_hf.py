#!/usr/bin/env python3
"""Upload the rendered MP4 to Hugging Face (free, no manual editing).

Kaggle cell (after kaggle_render.mjs finishes):

    !pip -q install huggingface_hub
    from huggingface_hub import HfApi
    api = HfApi(token=HF_TOKEN)            # add your token as a Kaggle Secret
    api.upload_file(
        path_or_fileobj="/kaggle/working/k-shaped-economy.mp4",
        path_in_repo="renders/k-shaped-economy-v1.mp4",
        repo_id="YOUR_USER/k-shaped-economy",
        repo_type="dataset",               # or a model repo — datasets serve raw files
    )
    print("done → https://huggingface.co/datasets/YOUR_USER/k-shaped-economy")

Run from a local shell instead:
    HF_TOKEN=hf_xxx python upload_hf.py k-shaped-economy.mp4 your-user/k-shaped-economy
"""
import os
import sys


def main() -> None:
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    mp4, repo_id = sys.argv[1], sys.argv[2]
    # U12 (F10 — THE UPLOAD GATE): the render harness writes RENDER-GATE-FAILED
    # next to the MP4 when the collision guard counted critical violations.
    # A defect-bearing render can no longer reach the channel — the fix is
    # required, not the exit code.
    mp4_dir = os.path.dirname(os.path.abspath(mp4)) or "."
    gate = os.path.join(mp4_dir, "RENDER-GATE-FAILED")
    if os.path.exists(gate):
        with open(gate, encoding="utf-8") as fh:
            count = fh.read().strip() or "?"
        sys.exit(
            f"UPLOAD BLOCKED: the render gate counted {count} critical collision "
            f"violations ({gate}). Fix the staging defects and re-render; the "
            f"upload path stays sealed until the cut passes."
        )
    # R4/U10 (F24 companion — THE FEED TWIN IS MANDATORY): a cut that passes
    # at 1080p can still fail at the 320px feed, where most impressions
    # happen. The pre-flight requires the feed contact sheet the repo's own
    # tool generates (tools/feed320.mjs → <mp4>.feed320.png) and refuses to
    # publish without it — the human-eye check of the feed twin is a gate,
    # not a suggestion. (--allow-no-feed overrides for re-uploads.)
    allow_no_feed = "--allow-no-feed" in sys.argv
    if not allow_no_feed:
        feed_sheet = os.path.join(mp4_dir, os.path.basename(mp4) + ".feed320.png")
        if not os.path.exists(feed_sheet):
            sys.exit(
                "UPLOAD BLOCKED: no feed contact sheet next to the MP4 "
                f"({feed_sheet}). Run: node tools/feed320.mjs --out "
                f"{feed_sheet}  — then eyeball the 320px twin, and pass "
                "--allow-no-feed only if this is a re-upload of a reviewed cut."
            )
    token = os.environ.get("HF_TOKEN")
    if not token:
        sys.exit("set HF_TOKEN (create a write token at hf.co/settings/tokens)")
    from huggingface_hub import HfApi

    api = HfApi(token=token)
    api.create_repo(repo_id, repo_type="dataset", exist_ok=True)
    path_in_repo = "renders/" + os.path.basename(mp4)
    api.upload_file(path_or_fileobj=mp4, path_in_repo=path_in_repo,
                    repo_id=repo_id, repo_type="dataset")
    url = f"https://huggingface.co/datasets/{repo_id}/blob/main/{path_in_repo}"
    print("uploaded →", url)


if __name__ == "__main__":
    main()
