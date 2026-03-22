from notion_client import AsyncClient
import re

async def export_note_to_notion(api_key: str, target_id: str, title: str, content: str, is_page: bool = False) -> str:
    """Exports a generated note to a user's Notion database or page."""
    notion = AsyncClient(auth=api_key)
    
    # Simple markdown to Notion block parser
    # Note: Notion blocks are limited in markdown mapping, so we'll do a basic text block approach
    blocks = []
    
    lines = content.split("\n")
    for line in lines:
        if line.startswith("# "):
            blocks.append({
                "object": "block",
                "type": "heading_1",
                "heading_1": {"rich_text": [{"type": "text", "text": {"content": line[2:]}}]}
            })
        elif line.startswith("## "):
            blocks.append({
                "object": "block",
                "type": "heading_2",
                "heading_2": {"rich_text": [{"type": "text", "text": {"content": line[3:]}}]}
            })
        elif line.startswith("### "):
            blocks.append({
                "object": "block",
                "type": "heading_3",
                "heading_3": {"rich_text": [{"type": "text", "text": {"content": line[4:]}}]}
            })
        elif line.startswith("- "):
            # remove stars if bolded
            clean_line = line[2:].replace("**", "")
            blocks.append({
                "object": "block",
                "type": "bulleted_list_item",
                "bulleted_list_item": {"rich_text": [{"type": "text", "text": {"content": clean_line}}]}
            })
        elif line.startswith("> "):
            clean_line = line[2:].replace("**", "")
            blocks.append({
                "object": "block",
                "type": "quote",
                "quote": {"rich_text": [{"type": "text", "text": {"content": clean_line}}]}
            })
        elif line.strip() == "---":
            blocks.append({
                "object": "block",
                "type": "divider",
                "divider": {}
            })
        elif line.strip() == "":
            pass
        else:
            # Paragraph
            clean_line = line.replace("**", "")
            blocks.append({
                "object": "block",
                "type": "paragraph",
                "paragraph": {"rich_text": [{"type": "text", "text": {"content": clean_line}}]}
            })

    try:
        parent_obj = {"page_id": target_id} if is_page else {"database_id": target_id}
        prop_obj = {
            "title": [
                {
                    "text": {
                        "content": title
                    }
                }
            ]
        }
        properties = {"title": prop_obj} if is_page else {"Name": prop_obj}

        new_page = await notion.pages.create(
            parent=parent_obj,
            properties=properties,
            children=blocks[:100]  # Notion allows max 100 blocks per request
        )
        return new_page["url"]
    except Exception as e:
        raise Exception(f"Notion export failed: {str(e)}")
