import { expect } from "chai";
import { ethers } from "hardhat";

describe("MultiSigWallet", function () {
  async function deployMultiSigFixture() {
    const [owner1, owner2, owner3, nonOwner, recipient] =
      await ethers.getSigners();

    const owners = [owner1.address, owner2.address, owner3.address];
    const requiredConfirmations = 2;

    const MultiSigWallet = await ethers.getContractFactory("MultiSigWallet");
    const wallet = await MultiSigWallet.deploy(owners, requiredConfirmations);
    await wallet.waitForDeployment();

    return { wallet, owner1, owner2, owner3, nonOwner, recipient };
  }

  it("should initialize owners and required confirmations correctly", async function () {
    const { wallet, owner1, owner2, owner3 } = await deployMultiSigFixture();

    const required = await wallet.required();
    expect(required).to.equal(2);

    expect(await wallet.owners(0)).to.equal(owner1.address);
    expect(await wallet.owners(1)).to.equal(owner2.address);
    expect(await wallet.owners(2)).to.equal(owner3.address);

    expect(await wallet.isOwner(owner1.address)).to.equal(true);
    expect(await wallet.isOwner(owner2.address)).to.equal(true);
    expect(await wallet.isOwner(owner3.address)).to.equal(true);
  });

  it("should allow only an owner to submit a transaction", async function () {
    const { wallet, nonOwner } = await deployMultiSigFixture();

    await expect(
      wallet
        .connect(nonOwner)
        .submitTransaction(nonOwner.address, 0n, "0x")
    ).to.be.reverted;
  });

  it("should allow an owner to submit a transaction and store it correctly", async function () {
    const { wallet, owner1, recipient } = await deployMultiSigFixture();

    const value = ethers.parseEther("1");

    // fund the multisig wallet
    await owner1.sendTransaction({
      to: await wallet.getAddress(),
      value,
    });

    await expect(
      wallet
        .connect(owner1)
        .submitTransaction(recipient.address, value, "0x")
    )
      .to.emit(wallet, "SubmitTransaction")
      .withArgs(owner1.address, 0, recipient.address, value, "0x");

    const txCount = await wallet.getTransactionCount();
    expect(txCount).to.equal(1);

    const tx = await wallet.getTransaction(0);
    expect(tx.to).to.equal(recipient.address);
    expect(tx.value).to.equal(value);
    expect(tx.executed).to.equal(false);
    expect(tx.numConfirmations).to.equal(0);
  });

  it("should allow owners to confirm and prevent double confirmation", async function () {
    const { wallet, owner1, owner2, recipient } = await deployMultiSigFixture();

    const value = ethers.parseEther("1");

    await owner1.sendTransaction({
      to: await wallet.getAddress(),
      value,
    });

    await wallet
      .connect(owner1)
      .submitTransaction(recipient.address, value, "0x");

    // owner1 confirms
    await expect(wallet.connect(owner1).confirmTransaction(0))
      .to.emit(wallet, "ConfirmTransaction")
      .withArgs(owner1.address, 0);

    // second confirmation by the same owner should revert
    await expect(
      wallet.connect(owner1).confirmTransaction(0)
    ).to.be.reverted;

    // owner2 confirms
    await expect(wallet.connect(owner2).confirmTransaction(0))
      .to.emit(wallet, "ConfirmTransaction")
      .withArgs(owner2.address, 0);

    const tx = await wallet.getTransaction(0);
    expect(tx.numConfirmations).to.equal(2);
  });

  it("should execute a transaction only after enough confirmations", async function () {
    const { wallet, owner1, owner2, recipient } = await deployMultiSigFixture();

    const value = ethers.parseEther("1");

    // fund the multisig wallet
    await owner1.sendTransaction({
      to: await wallet.getAddress(),
      value,
    });

    await wallet
      .connect(owner1)
      .submitTransaction(recipient.address, value, "0x");

    // with only one confirmation, execution must revert
    await wallet.connect(owner1).confirmTransaction(0);
    await expect(wallet.connect(owner1).executeTransaction(0)).to.be.reverted;

    // second confirmation
    await wallet.connect(owner2).confirmTransaction(0);

    const balanceBefore = await ethers.provider.getBalance(
      recipient.address
    );

    await expect(wallet.connect(owner1).executeTransaction(0))
      .to.emit(wallet, "ExecuteTransaction")
      .withArgs(owner1.address, 0);

    const tx = await wallet.getTransaction(0);
    expect(tx.executed).to.equal(true);

    const balanceAfter = await ethers.provider.getBalance(
      recipient.address
    );
    expect(balanceAfter - balanceBefore).to.equal(value);
  });

  it("should allow an owner to revoke confirmation before execution", async function () {
    const { wallet, owner1, owner2, recipient } = await deployMultiSigFixture();

    const value = ethers.parseEther("1");

    await owner1.sendTransaction({
      to: await wallet.getAddress(),
      value,
    });

    await wallet
      .connect(owner1)
      .submitTransaction(recipient.address, value, "0x");

    await wallet.connect(owner1).confirmTransaction(0);
    await wallet.connect(owner2).confirmTransaction(0);

    await expect(wallet.connect(owner1).revokeConfirmation(0))
      .to.emit(wallet, "RevokeConfirmation")
      .withArgs(owner1.address, 0);

    const tx = await wallet.getTransaction(0);
    expect(tx.numConfirmations).to.equal(1);

    // now there are not enough confirmations, execution must revert
    await expect(wallet.connect(owner2).executeTransaction(0)).to.be.reverted;
  });

  it("should prevent non-owners from confirming, revoking, or executing", async function () {
    const { wallet, owner1, owner2, nonOwner, recipient } =
      await deployMultiSigFixture();

    const value = ethers.parseEther("1");

    await owner1.sendTransaction({
      to: await wallet.getAddress(),
      value,
    });

    await wallet
      .connect(owner1)
      .submitTransaction(recipient.address, value, "0x");

    await wallet.connect(owner1).confirmTransaction(0);
    await wallet.connect(owner2).confirmTransaction(0);

    await expect(
      wallet.connect(nonOwner).confirmTransaction(0)
    ).to.be.reverted;

    await expect(
      wallet.connect(nonOwner).revokeConfirmation(0)
    ).to.be.reverted;

    await expect(
      wallet.connect(nonOwner).executeTransaction(0)
    ).to.be.reverted;
  });

  it("should revert when revoking a confirmation that does not exist", async function () {
    const { wallet, owner1, recipient } = await deployMultiSigFixture();

    const value = ethers.parseEther("1");

    await owner1.sendTransaction({
      to: await wallet.getAddress(),
      value,
    });

    await wallet
      .connect(owner1)
      .submitTransaction(recipient.address, value, "0x");

    // owner1 did not confirm yet, revoke should revert
    await expect(
      wallet.connect(owner1).revokeConfirmation(0)
    ).to.be.reverted;
  });

  it("should revert for invalid transaction index", async function () {
    const { wallet, owner1 } = await deployMultiSigFixture();

    // there are no transactions yet, index 0 must be invalid
    await expect(
      wallet.connect(owner1).confirmTransaction(0)
    ).to.be.reverted;

    await expect(
      wallet.connect(owner1).executeTransaction(0)
    ).to.be.reverted;

    await expect(
      wallet.connect(owner1).revokeConfirmation(0)
    ).to.be.reverted;
  });
});