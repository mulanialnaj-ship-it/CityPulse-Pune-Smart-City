"""
CityPulse Modular Civic Problem Image Classifier Pipeline (Reference Training Script)

Requirements (SRS AI-02):
    pip install torch torchvision scikit-learn matplotlib numpy pillow

Dataset directory structure:
    dataset/
      train/
        pothole/
        garbage/
        streetlight/
        other/
      val/
        pothole/
        garbage/
        streetlight/
        other/

Usage:
    python ml/train_classifier.py --data-dir ./dataset --epochs 10 --output ./ml/citypulse_cnn.pt

Notes:
    - Uses MobileNetV3-Small transfer learning for fast inference on CPU/edge servers.
    - Evaluates validation accuracy and prints a 4-class confusion matrix.
    - At runtime in this Node.js + Firebase deployment, server.ts uses @google/genai
      (gemini-4-hydrogen) for zero-shot civic image classification, with manual fallback.
"""

import argparse
from pathlib import Path


def train_and_evaluate(data_dir: str, epochs: int, batch_size: int, output_path: str) -> None:
    import torch
    import torch.nn as nn
    from torch.utils.data import DataLoader
    from torchvision import datasets, models, transforms
    from sklearn.metrics import accuracy_score, classification_report, confusion_matrix

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    train_tfms = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.RandomHorizontalFlip(),
        transforms.ColorJitter(brightness=0.15, contrast=0.15),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])
    val_tfms = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])

    train_ds = datasets.ImageFolder(Path(data_dir) / "train", transform=train_tfms)
    val_ds = datasets.ImageFolder(Path(data_dir) / "val", transform=val_tfms)

    train_loader = DataLoader(train_ds, batch_size=batch_size, shuffle=True)
    val_loader = DataLoader(val_ds, batch_size=batch_size, shuffle=False)

    num_classes = len(train_ds.classes)
    model = models.mobilenet_v3_small(weights=models.MobileNet_V3_Small_Weights.DEFAULT)
    model.classifier[3] = nn.Linear(model.classifier[3].in_features, num_classes)
    model = model.to(device)

    criterion = nn.CrossEntropyLoss()
    optimizer = torch.optim.AdamW(model.parameters(), lr=3e-4)

    for epoch in range(1, epochs + 1):
        model.train()
        running_loss = 0.0
        for imgs, labels in train_loader:
            imgs, labels = imgs.to(device), labels.to(device)
            optimizer.zero_grad()
            logits = model(imgs)
            loss = criterion(logits, labels)
            loss.backward()
            optimizer.step()
            running_loss += loss.item()
        print(f"Epoch {epoch}/{epochs} | Train Loss: {running_loss / max(1, len(train_loader)):.4f}")

    # Evaluation + Confusion Matrix (SRS AI-02)
    model.eval()
    y_true, y_pred = [], []
    with torch.no_grad():
        for imgs, labels in val_loader:
            imgs = imgs.to(device)
            preds = model(imgs).argmax(dim=1).cpu().tolist()
            y_pred.extend(preds)
            y_true.extend(labels.tolist())

    acc = accuracy_score(y_true, y_pred)
    cm = confusion_matrix(y_true, y_pred)
    print(f"\nValidation Accuracy: {acc * 100:.2f}%")
    print("Classes:", train_ds.classes)
    print("Confusion Matrix:\n", cm)
    print("\nClassification Report:\n", classification_report(y_true, y_pred, target_names=train_ds.classes))

    torch.save({"model_state": model.state_dict(), "classes": train_ds.classes}, output_path)
    print(f"Saved trained weights to {output_path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train CityPulse civic issue image classifier")
    parser.add_argument("--data-dir", required=True, help="Path to dataset directory with train/ and val/")
    parser.add_argument("--epochs", type=int, default=10)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--output", default="./ml/citypulse_cnn.pt")
    args = parser.parse_args()
    train_and_evaluate(args.data_dir, args.epochs, args.batch_size, args.output)
