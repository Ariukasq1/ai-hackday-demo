# ai-hackday-demo

Express + TypeScript API. Deployable on a Microsoft Azure Virtual Machine (same pattern as AWS EC2).

## Local

```bash
npm install
npm run dev
```

## Azure VM deploy (EC2-style)

### 1. Create the VM

1. Azure Portal → **Create a resource** → **Virtual machine**
2. Image: **Ubuntu Server 22.04/24.04 LTS**
3. Size: e.g. `Standard_B1s` / `B2s`
4. Auth: SSH public key (user often `azureuser`)
5. Optional: paste `deploy/cloud-init.yaml` into **Advanced → Custom data**
6. Create the VM

### 2. Open ports (NSG ≈ EC2 Security Group)

Inbound rules on the Network Security Group:

| Priority | Name   | Port | Protocol | Source |
|----------|--------|------|----------|--------|
| 1000     | SSH    | 22   | TCP      | Your IP |
| 1010     | HTTP   | 80   | TCP      | Any    |
| 1020     | HTTPS  | 443  | TCP      | Any (optional) |

App listens on `3000` behind nginx — do **not** expose 3000 publicly.

### 3. First-time setup on the VM

```bash
ssh azureuser@<VM_PUBLIC_IP>

# clone your repo, then:
cd ai-hackday-demo
bash deploy/setup-azure-vm.sh
```

Or with clone in one step:

```bash
REPO_URL=https://github.com/<you>/ai-hackday-demo.git bash -c '
  git clone "$REPO_URL" ~/ai-hackday-demo &&
  bash ~/ai-hackday-demo/deploy/setup-azure-vm.sh
'
```

This installs Node 22, nginx, PM2, builds the app, and starts it.

### 4. Redeploy updates

```bash
ssh azureuser@<VM_PUBLIC_IP>
cd ~/ai-hackday-demo
bash deploy/deploy.sh
```

### 5. Verify

```bash
curl http://<VM_PUBLIC_IP>/health
# {"status":"healthy"}
```

## Layout

```
deploy/
  setup-azure-vm.sh   # first boot / bootstrap
  deploy.sh           # pull + build + pm2 reload
  nginx.conf          # reverse proxy → :3000
  cloud-init.yaml     # Azure custom data (optional)
  ai-hackday-demo.service  # systemd alternative to PM2
ecosystem.config.cjs  # PM2 process config
```

## PM2 vs systemd

Default scripts use **PM2**. To use systemd instead:

```bash
sudo cp deploy/ai-hackday-demo.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now ai-hackday-demo
```
