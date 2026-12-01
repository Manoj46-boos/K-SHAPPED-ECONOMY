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
