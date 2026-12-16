"""HAYDEN voice switcher: one action that changes the speaking voice of Assist pipelines.

Adds the action ``hayden_voice.set_voice`` with a ``voice`` field (a Piper voice id such as
``en_GB-alan-medium``). Every Assist pipeline whose text-to-speech engine is Piper gets that voice.
Enable it with ``hayden_voice:`` in configuration.yaml.
"""

from __future__ import annotations

import logging

import voluptuous as vol

from homeassistant.components.assist_pipeline import async_get_pipelines, async_update_pipeline
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType

DOMAIN = "hayden_voice"
_LOGGER = logging.getLogger(__name__)

CONFIG_SCHEMA = cv.empty_config_schema(DOMAIN)
SET_VOICE_SCHEMA = vol.Schema({vol.Required("voice"): cv.string})


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Register the set_voice action."""

    async def set_voice(call: ServiceCall) -> None:
        voice = call.data["voice"].strip()
        changed = 0
        for pipeline in async_get_pipelines(hass):
            engine = (pipeline.tts_engine or "").lower()
            if "piper" not in engine:
                continue
            if pipeline.tts_voice == voice:
                continue
            await async_update_pipeline(hass, pipeline, tts_voice=voice)
            changed += 1
        _LOGGER.info("Set voice %s on %s Assist pipeline(s)", voice, changed)

    hass.services.async_register(DOMAIN, "set_voice", set_voice, schema=SET_VOICE_SCHEMA)
    return True
